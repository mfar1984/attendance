/**
 * Verifies the firmware read out of a TA Push poll, and which makes a form may offer.
 *
 * Pure, so it runs without a database or a terminal. The firmware string decides whether a
 * face photograph is pushed to a unit, so a wrong parse is a queue of commands that never apply.
 */
import { DeviceVendor, OFFERED_VENDORS, protocolHasDriver } from '../packages/shared/src/index.js';
import { firmwareFromInfo } from '../packages/terminal-drivers/src/index.js';

let failures = 0;

function check(description: string, actual: unknown, expected: unknown): void {
  const pass = String(actual) === String(expected);
  console.log(`  ${pass ? '[ok]  ' : '[FAIL]'} ${description}`);
  if (!pass) {
    console.log(`         expected ${String(expected)}`);
    console.log(`         actual   ${String(actual)}`);
    failures += 1;
  }
}

console.log('Firmware from INFO');
check(
  'the first field, without its "Ver" prefix',
  firmwareFromInfo('Ver 8.0.4.2-20200331,3,2,10,192.168.1.201,10,7,12,1,11111'),
  '8.0.4.2-20200331',
);
check('a bare version', firmwareFromInfo('1.5.3,0,0,0'), '1.5.3');
check('a platform prefix is kept', firmwareFromInfo('ZAM180-NF50VA-Ver1.5.2,1,1'), 'ZAM180-NF50VA-Ver1.5.2');
check('no INFO at all', firmwareFromInfo(null), null);
check('an empty INFO', firmwareFromInfo(''), null);
check('a first field with no version in it', firmwareFromInfo('unknown,3,2'), null);
check('never longer than the column', firmwareFromInfo(`Ver 1.5.${'9'.repeat(80)}`)?.length, 32);

console.log('Makes a form may offer');
check('Hikvision is offered', OFFERED_VENDORS.includes(DeviceVendor.hikvision), true);
check('ZKTeco is offered', OFFERED_VENDORS.includes(DeviceVendor.zkteco), true);
check('Dahua is not, while it has no driver', OFFERED_VENDORS.includes(DeviceVendor.dahua), false);
check('dahua-cgi has no driver', protocolHasDriver('dahua-cgi'), false);
check('isapi has one', protocolHasDriver('isapi'), true);

if (failures > 0) {
  console.error(`\n${String(failures)} check(s) failed`);
  process.exit(1);
}
console.log('\nAll checks passed');
