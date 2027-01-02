import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:image/image.dart' as img;
import 'package:image_picker/image_picker.dart';

/// A photo ready to send: turned upright, made smaller, and with everything the camera wrote
/// about the place, the time and the phone left behind.
Future<Uint8List?> takePhoto({bool camera = true, bool front = false, int longest = 1600}) async {
  final picked = await ImagePicker().pickImage(
    source: camera ? ImageSource.camera : ImageSource.gallery,
    preferredCameraDevice: front ? CameraDevice.front : CameraDevice.rear,
    requestFullMetadata: false,
  );
  if (picked == null) return null;
  return compute(cleanPhoto, (await picked.readAsBytes(), longest));
}

Uint8List? cleanPhoto((Uint8List, int) input) {
  final (bytes, longest) = input;
  final decoded = img.decodeImage(bytes);
  if (decoded == null) return null;
  var picture = img.bakeOrientation(decoded);
  final side = math.max(picture.width, picture.height);
  if (side > longest) {
    picture = img.copyResize(
      picture,
      width: (picture.width * longest / side).round(),
      height: (picture.height * longest / side).round(),
      interpolation: img.Interpolation.average,
    );
  }
  // A fresh picture from the pixels alone, so no metadata can come along.
  final bare = img.Image.fromBytes(width: picture.width, height: picture.height, bytes: picture.convert(numChannels: 3).toUint8List().buffer, numChannels: 3);
  return img.encodeJpg(bare, quality: 80);
}
