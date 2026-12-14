// Panel petin ustune gelince petin gidecegi yer (Efe, 2026-12-14): panelin yanindaki bosluk, ekranin alt satirinda.
// Yer yoksa (panel tam ekran ya da ekran dar) null: pet saklanir. Saf hesap; main.js cagirir, test/pet-kenar.test.js dener.
const kesisim = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

// pet: { x, y, width, height }; panel: bounds ya da null; wa: ekranin calisma alani
const ortuyor = (pet, panel) => Boolean(panel) && kesisim(pet, panel) > pet.width * pet.height * 0.15;

function kenarYeri(pet, panel, wa) {
  const y = wa.y + wa.height - pet.height;
  const adaylar = [panel.x + panel.width + 8, panel.x - pet.width - 8]
    .filter((x) => x >= wa.x && x + pet.width <= wa.x + wa.width)
    .filter((x) => kesisim({ x, y, width: pet.width, height: pet.height }, panel) === 0)
    .sort((a, b) => Math.abs(a - pet.x) - Math.abs(b - pet.x));
  return adaylar.length ? { x: adaylar[0], y } : null;
}

module.exports = { kesisim, ortuyor, kenarYeri };
