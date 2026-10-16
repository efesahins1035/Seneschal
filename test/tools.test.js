import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { toolMap, isSensitivePath } from '../src/hands/tools.js';

const tier = (name, args) => toolMap.get(name).tier(args);

test('acil servis: Türkçe ekli halleri de "asla"', () => {
  for (const kisi of ['polis', 'Polise', 'ambulansa', 'İtfaiyeye', 'emniyete', '112', '155 polis imdat', 'jandarmaya']) {
    assert.equal(tier('baskasina_mesaj', { kisi, kanal: 'telefon' }), 'asla', kisi);
  }
  assert.equal(tier('baskasina_mesaj', { kisi: 'Ayşe', kanal: '112 üzerinden' }), 'asla', 'kanal da denetlenir');
  assert.equal(tier('eposta_gonder', { kime: 'ihbar@egm.gov.tr' }), 'asla');
  assert.equal(tier('eposta_gonder', { kime: 'bilgi@jandarma.gov.tr' }), 'asla');
});

test('acil servis: sıradan kişiler "sorarak" kalır', () => {
  for (const kisi of ['Ayşe', 'annem', 'Mehmet Polat', 'hoca']) {
    assert.equal(tier('baskasina_mesaj', { kisi, kanal: 'whatsapp' }), 'sorarak', kisi);
  }
  assert.equal(tier('eposta_gonder', { kime: 'hoca@uni.edu.tr' }), 'sorarak');
  assert.equal(tier('eposta_gonder', { kime: 'kargo1120@firma.com' }), 'sorarak', 'sayı başka bir sayının parçasıysa acil değil');
});

test('hassas dosyalar okunmaz', async () => {
  const home = os.homedir();
  for (const f of [
    path.join(home, '.ssh', 'id_rsa'),
    path.join(home, '.ssh'),
    path.join(home, 'AppData', 'Local', 'Google', 'Chrome', 'User Data', 'Default', 'Login Data'),
    path.join(home, 'AppData', 'Roaming', 'Mozilla', 'Firefox', 'Profiles', 'x', 'logins.json'),
    path.join(home, 'proje', '.env'),
    path.join(home, 'proje', '.env.local'),
    path.join(home, 'Belgeler', 'kasa.kdbx'),
  ]) assert.ok(isSensitivePath(f), f);
  for (const f of [path.join(home, 'Desktop', 'notlar.txt'), path.join(home, 'proje', '.env.example.md'), path.join(home, 'proje', '.env.example'), path.join(home, 'Downloads', 'ders.pdf')]) {
    assert.ok(!isSensitivePath(f), f);
  }
  await assert.rejects(toolMap.get('dosya_oku').run({ yol: '~/.ssh/id_rsa' }), /hassas/);
  await assert.rejects(toolMap.get('klasor_listele').run({ yol: '~/.ssh' }), /hassas/);
});

test('internet araçları kayda geçer', () => {
  assert.notEqual(toolMap.get('web_ara').log, false);
  assert.notEqual(toolMap.get('sayfa_oku').log, false);
});
