// Sifreli disa aktarmayi acar: node scripts/coz.js <dosya.json> [cikti.json]
// Sifre SENESCHAL_SIFRE ortam degiskeninden ya da gizli istemle alinir (komut satirina yazilmaz: gecmise dusmesin).
import fs from 'node:fs';
import readline from 'node:readline';
import { coz } from '../src/core/sifreli.js';

const [girdi, cikti] = process.argv.slice(2);
if (!girdi) { console.error('Kullanım: node scripts/coz.js <şifreli.json> [çıktı.json]'); process.exit(2); }

const sor = () => new Promise((resolve) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  rl._writeToOutput = (s) => { if (s.includes('Şifre')) process.stdout.write(s); };
  rl.question('Şifre: ', (v) => { rl.close(); process.stdout.write('\n'); resolve(v); });
});

try {
  const paket = JSON.parse(fs.readFileSync(girdi, 'utf8'));
  const sifre = process.env.SENESCHAL_SIFRE ?? await sor();
  const veri = coz(paket, sifre);
  const hedef = cikti || girdi.replace(/(\.json)?$/i, '-acik.json');
  fs.writeFileSync(hedef, JSON.stringify(veri, null, 2));
  console.log(`Açıldı: ${hedef}`);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
