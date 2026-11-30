// Kurulum dosyasinin surumu kok package.json'dan gelir (tek kaynak): pet/package.json'a yazar
const fs = require('fs');
const path = require('path');
const kok = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).version;
const f = path.join(__dirname, 'package.json');
const pet = JSON.parse(fs.readFileSync(f, 'utf8'));
if (pet.version !== kok) { pet.version = kok; fs.writeFileSync(f, `${JSON.stringify(pet, null, 2)}\n`); }
console.log(`surum ${kok}`);
