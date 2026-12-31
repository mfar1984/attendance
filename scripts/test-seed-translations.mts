/**
 * Verifies `seed-translations.mts --tambah-sahaja`: a text edited in Alih Bahasa stays as edited,
 * a label with no text yet gets the file's text, and nothing else is written.
 *
 * Runs against the local database. It edits one English text and removes another, runs the seed
 * in a child process, and puts both back as it found them, whatever happens.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { EN_LABELS } = await import('./translations/en.js');

let failures = 0;
function check(description: string, pass: boolean, detail = ''): void {
  console.log(`  ${pass ? '[ok]  ' : '[FAIL]'} ${description}${pass || detail === '' ? '' : ` — ${detail}`}`);
  if (!pass) failures += 1;
}

const prisma = db();
const keys = Object.keys(EN_LABELS);
const labels = await prisma.translationLabel.findMany({
  where: { key: { in: keys.slice(0, 200) }, retiredAt: null },
  include: { values: { where: { locale: 'en' } } },
});
const withText = labels.filter((label) => label.values.length === 1);
if (withText.length < 2) {
  console.error('Need two English labels with text in this database. Run seed-translations.mts en first.');
  await disconnectDb();
  process.exit(2);
}
const edited = withText[0]!;
const removed = withText[1]!;
const editedBefore = edited.values[0]!;
const removedBefore = removed.values[0]!;
const totalBefore = await prisma.translationValue.count({ where: { locale: 'en' } });

const run = (...args: string[]) =>
  spawnSync(process.execPath, ['--env-file=.env', join('node_modules', 'tsx', 'dist', 'cli.mjs'), 'scripts/seed-translations.mts', 'en', ...args], {
    encoding: 'utf8',
    env: { ...process.env, RUN_WORKERS: 'false' },
  });

try {
  await prisma.translationValue.update({ where: { labelId_locale: { labelId: edited.id, locale: 'en' } }, data: { text: 'UJIAN suntingan Alih Bahasa' } });
  await prisma.translationValue.delete({ where: { labelId_locale: { labelId: removed.id, locale: 'en' } } });

  const result = run('--tambah-sahaja');
  check('arahan berjaya', result.status === 0, result.stderr.slice(0, 300));
  const editedAfter = await prisma.translationValue.findUnique({ where: { labelId_locale: { labelId: edited.id, locale: 'en' } } });
  const removedAfter = await prisma.translationValue.findUnique({ where: { labelId_locale: { labelId: removed.id, locale: 'en' } } });
  check('teks yang disunting kekal', editedAfter?.text === 'UJIAN suntingan Alih Bahasa', editedAfter?.text ?? '(tiada)');
  check('label tanpa teks diisi daripada fail', removedAfter?.text === (EN_LABELS as Record<string, string>)[removed.key]?.trim(), removedAfter?.text ?? '(tiada)');
  check('bilangan teks Inggeris kembali seperti asal', (await prisma.translationValue.count({ where: { locale: 'en' } })) === totalBefore);
  check('output menyenaraikan label yang dikekalkan', result.stdout.includes(edited.key), result.stdout.slice(-400));
  check('output menyebut tambah sahaja', result.stdout.includes('tambah sahaja'));
} finally {
  await prisma.translationValue.upsert({
    where: { labelId_locale: { labelId: edited.id, locale: 'en' } },
    create: { labelId: edited.id, locale: 'en', text: editedBefore.text, updatedBy: editedBefore.updatedBy },
    update: { text: editedBefore.text, updatedBy: editedBefore.updatedBy },
  });
  await prisma.translationValue.upsert({
    where: { labelId_locale: { labelId: removed.id, locale: 'en' } },
    create: { labelId: removed.id, locale: 'en', text: removedBefore.text, updatedBy: removedBefore.updatedBy },
    update: { text: removedBefore.text, updatedBy: removedBefore.updatedBy },
  });
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan GAGAL.`);
process.exit(failures === 0 ? 0 : 1);
