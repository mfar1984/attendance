import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:image/image.dart' as img;
import 'package:pintams/core/api.dart';
import 'package:pintams/core/photos.dart';
import 'package:pintams/core/punches.dart';
import 'package:pintams/core/store.dart';

http.Response reply(int status, Object body, {Map<String, String> headers = const {}}) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json', ...headers});

Json pair(int n, {Duration life = const Duration(minutes: 15)}) => {
  'accessToken': 'masuk$n',
  'accessExpiresAt': DateTime.now().add(life).toUtc().toIso8601String(),
  'refreshToken': 'segar$n',
};

/// A server that answers as the real one does, and remembers what it was sent.
class Fake {
  Fake({this.life = const Duration(minutes: 15)});

  final Duration life;
  int refreshes = 0;
  int signedOut = 0;
  final List<Json> punches = [];
  final List<String> tokens = [];

  /// Answers for the next punches, in order. Empty: accept.
  final List<http.Response? Function()> next = [];

  Future<http.Response> call(http.Request request) async {
    final path = request.url.path;
    await Future<void>.delayed(const Duration(milliseconds: 5));
    if (path == '/api/app/token') return reply(200, {...pair(0, life: life), 'user': {'staffId': 7, 'fullName': 'Aminah'}});
    if (path == '/api/app/token/refresh') {
      final given = (jsonDecode(request.body) as Json)['refreshToken'];
      if (given != 'segar$refreshes') return reply(401, {'error': 'x', 'code': 'refresh_reused'});
      refreshes++;
      return reply(200, pair(refreshes));
    }
    tokens.add(request.headers['authorization'] ?? '');
    if (request.headers['authorization'] != 'Bearer masuk$refreshes') return reply(401, {'error': 'x', 'code': 'unauthorized'});
    if (path == '/api/saya/punch') {
      if (next.isNotEmpty) {
        final answer = next.removeAt(0)();
        if (answer == null) throw http.ClientException('tiada talian');
        return answer;
      }
      punches.add(jsonDecode(request.body) as Json);
      return reply(200, {'duplicate': false, 'flags': <String>[]});
    }
    return reply(200, {'ok': true});
  }
}

Future<(Api, PunchQueue, MemoryStore)> signedIn(Fake server) async {
  final store = MemoryStore();
  final api = Api(store, client: MockClient(server.call), base: 'https://ujian.example');
  await api.load();
  await api.signIn(email: 'a@b.c', password: 'x', installationId: newUuid());
  final queue = PunchQueue(api, store, clock: () async => (elapsedMs: 5000, bootCount: 3));
  await queue.open('7');
  return (api, queue, store);
}

void main() {
  group('tokens', () {
    test('ten requests with a spent token make one refresh', () async {
      final server = Fake(life: Duration.zero);
      final (api, _, _) = await signedIn(server);
      await Future.wait([for (var i = 0; i < 10; i++) api.get('/api/x')]);
      expect(server.refreshes, 1);
      expect(server.tokens.toSet(), {'Bearer masuk1'});
    });

    test('a token the server no longer takes is renewed and the request sent again', () async {
      final server = Fake();
      final (api, _, store) = await signedIn(server);
      server.refreshes = 0;
      await store.writeJson('tokens', {...pair(9), 'refreshToken': 'segar0'});
      await api.load();
      expect(await api.get('/api/x'), {'ok': true});
      expect(server.refreshes, 1);
      expect((await store.readJson('tokens') as Json)['refreshToken'], 'segar1');
    });

    test('a refused refresh signs the phone out and says why', () async {
      final server = Fake(life: Duration.zero);
      final (api, _, store) = await signedIn(server);
      server.refreshes = 5;
      ApiError? reason;
      api.onSignedOut = (error) => reason = error;
      await expectLater(api.get('/api/x'), throwsA(isA<ApiError>()));
      expect(reason?.code, 'refresh_reused');
      expect(api.signedIn, false);
      expect(await store.read('tokens'), isNull);
    });

    test('no connection keeps the person signed in', () async {
      final store = MemoryStore();
      await store.writeJson('tokens', pair(0, life: Duration.zero));
      final api = Api(store, client: MockClient((_) async => throw http.ClientException('x')), base: 'https://ujian.example');
      await api.load();
      await expectLater(api.get('/api/x'), throwsA(isA<ApiError>().having((e) => e.offline, 'offline', true)));
      expect(api.signedIn, true);
    });
  });

  group('punches', () {
    test('sent at once, with the running clock and an offset on the time', () async {
      final server = Fake();
      final (_, queue, store) = await signedIn(server);
      final outcome = await queue.punch(direction: 'in');
      expect(outcome.reply, isNotNull);
      expect(queue.waiting, isEmpty);
      expect(await store.read('punches:7'), isNull);
      final sent = server.punches.single;
      expect(sent.keys.toSet(), {'clientPunchId', 'deviceTime', 'sentAt', 'elapsedMs', 'sentElapsedMs', 'bootCount', 'sentBootCount', 'latitude', 'longitude', 'isMock', 'direction'});
      expect(sent['deviceTime'], matches(r'^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$'));
      expect(sent['latitude'], isNull);
    });

    test('kept without a connection, and sent later in order with the same ids', () async {
      final server = Fake()..next.addAll([() => null, () => null]);
      final (api, queue, store) = await signedIn(server);
      final first = await queue.punch(direction: 'in');
      await queue.punch(direction: 'out');
      expect(first.reply, isNull);
      expect(first.error!.offline, true);
      expect(queue.waiting.length, 2);

      // The app was closed and opened again.
      final later = PunchQueue(api, store, clock: () async => null);
      await later.open('7');
      final ids = later.waiting.map((row) => row['clientPunchId']).toList();
      expect(ids.length, 2);
      expect(await later.flush(), isNull);
      expect(server.punches.map((row) => row['clientPunchId']), ids);
      expect(server.punches.map((row) => row['direction']), ['in', 'out']);
      expect(server.punches.first.containsKey('sentElapsedMs'), false);
      expect(await store.read('punches:7'), isNull);
    });

    test('a server fault keeps the punch and stops the run', () async {
      final server = Fake()..next.add(() => reply(502, {}));
      final (_, queue, _) = await signedIn(server);
      await queue.add(direction: 'in');
      await queue.add(direction: 'out');
      final error = await queue.flush();
      expect(error!.temporary, true);
      expect(queue.blocked, isNull);
      expect(queue.waiting.length, 2);
      expect(server.punches, isEmpty);
    });

    test('a locked-out phone keeps the punch and says why', () async {
      final server = Fake()..next.add(() => reply(409, {'error': 'Telefon lain', 'code': 'device_mismatch'}));
      final (_, queue, _) = await signedIn(server);
      final outcome = await queue.punch(direction: 'in');
      expect(outcome.error!.code, 'device_mismatch');
      expect(queue.blocked!.code, 'device_mismatch');
      expect(queue.waiting.length, 1);
    });

    test('a punch the server will never take is set aside, and the next one goes', () async {
      final server = Fake()..next.add(() => reply(400, {'error': 'Masa terlalu lama', 'code': 'validation'}));
      final (_, queue, _) = await signedIn(server);
      await queue.add(direction: 'in');
      await queue.add(direction: 'out');
      expect(await queue.flush(), isNull);
      expect(server.punches.single['direction'], 'out');
      expect(queue.waiting, isEmpty);
      expect(queue.rejected.single['rejected'], 'Masa terlalu lama');
      await queue.discardRejected(queue.rejected.single);
      expect(queue.rejected, isEmpty);
    });

    test('without the server, offers out after this phone clocked in, for sixteen hours', () async {
      final store = MemoryStore();
      var now = DateTime(2027, 1, 5, 21);
      final api = Api(store, client: MockClient((_) async => throw http.ClientException('x')), base: 'https://ujian.example');
      PunchQueue make() => PunchQueue(api, store, now: () => now, clock: () async => null);
      final queue = make();
      await queue.open('7');
      expect(queue.guess, 'in');
      await queue.add(direction: 'in');
      now = DateTime(2027, 1, 6, 7);
      final later = make();
      await later.open('7');
      expect(later.guess, 'out');
      await later.add(direction: 'out');
      expect(later.guess, 'in');
      await later.add(direction: 'in');
      now = DateTime(2027, 1, 7, 7);
      expect(later.guess, 'in');
      await later.open('8');
      expect(later.guess, 'in');
    });

    test('two sends at once send each punch once', () async {
      final server = Fake();
      final (_, queue, _) = await signedIn(server);
      await queue.add(direction: 'in');
      await Future.wait([queue.flush(), queue.flush(), queue.punch(direction: 'out')]);
      expect(server.punches.map((row) => row['direction']), ['in', 'out']);
    });

    test('one person never sends another person\'s punch', () async {
      final server = Fake()..next.add(() => null);
      final (_, queue, _) = await signedIn(server);
      await queue.punch(direction: 'in');
      await queue.open('8');
      expect(queue.waiting, isEmpty);
      await queue.flush();
      expect(server.punches, isEmpty);
      await queue.open('7');
      expect(queue.waiting.length, 1);
    });
  });

  test('ids are version 4 UUIDs and differ', () {
    final made = {for (var i = 0; i < 500; i++) newUuid()};
    expect(made.length, 500);
    for (final id in made) {
      expect(id, matches(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'));
    }
  });

  test('a photo is made smaller and loses what the camera wrote about it', () {
    final picture = img.Image(width: 2400, height: 1200)..exif.imageIfd['Make'] = img.IfdValueAscii('KameraRahsia');
    picture.exif.imageIfd.orientation = 6;
    final before = img.encodeJpg(picture);
    expect(latin1.decode(before), contains('KameraRahsia'));
    final after = cleanPhoto((before, 1000))!;
    expect(latin1.decode(after), isNot(contains('KameraRahsia')));
    expect(latin1.decode(after), isNot(contains('Exif')));
    final read = img.decodeJpg(after)!;
    expect((read.width, read.height), (500, 1000));
  });
}
