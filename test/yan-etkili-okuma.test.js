import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyCommand } from '../src/hands/safety.js';

test('okuma gibi gorunen yan etkili ya da hassas sorgu izinsiz calismaz', () => {
  for (const c of ['Get-WmiObject Win32_Product', 'Get-CimInstance -ClassName win32_product', 'Get-Content log.txt -Wait', 'Get-ItemProperty HKLM:\\SAM', 'Get-ChildItem HKLM:\\SECURITY\\Policy']) assert.notEqual(classifyCommand(c).level, 'safe', c);
  for (const c of ['Get-WmiObject Win32_Processor', 'Get-Content log.txt -Tail 5', 'Get-ItemProperty HKLM:\\Software\\x', 'Get-ChildItem C:\\waiting']) assert.equal(classifyCommand(c).level, 'safe', c);
});
