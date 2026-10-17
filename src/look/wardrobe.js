// Gardirop: Seneschal'in gorunumu. Saf modul (bagimliligi yok): sunucu, web arayuzu ve pet ayni cizimi kullanir.
// Figur 64x84'luk bir SVG; yuz her zaman ayni yerde (32,23) ve yuzsuz (karanlik + iki goz), kapuson sart.
// Katmanlar: ust (govde) -> kor (gogusteki isik) -> kapuson (arka/ana/on) -> yuz -> aksesuar.
// Pet animasyonlari .body .face .eyes .glow .ember siniflarina baglidir; bunlar korunur.

export const RENK = {
  buz: { ad: 'Buz', c1: '#8b9cc4', c2: '#c9d6f0', c3: '#4d5c80' },
  gece: { ad: 'Gece', c1: '#34436b', c2: '#6f86c0', c3: '#1e2742' },
  kor: { ad: 'Kor', c1: '#c2643a', c2: '#f0a35e', c3: '#7a3a1f' },
  orman: { ad: 'Orman', c1: '#3f6b4f', c2: '#8fc4a0', c3: '#24402f' },
  bordo: { ad: 'Bordo', c1: '#7a2e3b', c2: '#c46576', c3: '#4a1a23' },
  pembe: { ad: 'Pembe', c1: '#e58fb4', c2: '#ffd1e4', c3: '#b45b84' },
  lavanta: { ad: 'Lavanta', c1: '#7b6aa8', c2: '#c4b8ec', c3: '#4a3f6b' },
  kum: { ad: 'Kum', c1: '#b89a6a', c2: '#f0dfbd', c3: '#7a6440' },
  komur: { ad: 'Kömür', c1: '#3a3f48', c2: '#8a93a3', c3: '#1f2228' },
  krem: { ad: 'Krem', c1: '#e9e1d0', c2: '#ffffff', c3: '#a89f8c' },
};

// ---------- kapuson ----------
const HOOD = 'M32 4 C19 4 14 15 15 25 Q16 33 22 36 L42 36 Q48 33 49 25 C50 15 45 4 32 4 Z';
const HOOD_SIVRI = 'M32 -3 C27 5 15 11 15 25 Q16 33 22 36 L42 36 Q48 33 49 25 C49 13 40 7 32 -3 Z';
const HOOD_KESIS = 'M32 2.5 C17 2.5 11 15 12 26 Q13 35 20 38.5 L44 38.5 Q51 35 52 26 C53 15 47 2.5 32 2.5 Z';
const FUR = (color) => `<ellipse cx="32" cy="23" rx="10.6" ry="11.9" fill="none" stroke="${color}" stroke-width="3.4" stroke-dasharray="1.1 .9" stroke-linecap="round"/><ellipse cx="32" cy="23" rx="10.6" ry="11.9" fill="none" stroke="${color}" stroke-width="2" opacity=".9"/>`;
const mirror = (svg) => `<g transform="translate(64 0) scale(-1 1)">${svg}</g>`;
const heart = (x, y, s, fill) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 1.2 C-1.6 -.6 -3 .6 -2 2 L0 4 L2 2 C3 .6 1.6 -.6 0 1.2 Z" fill="${fill}"/>`;

// shape: dis hat; under: kapusonun arkasinda kalanlar; over: kapusonun ustunde; front: yuzun ustunde
export const KAPUSON = {
  erkek: [
    { id: 'klasik', ad: 'Klasik' },
    { id: 'sivri', ad: 'Sivri uçlu', shape: HOOD_SIVRI },
    { id: 'ipli', ad: 'İpli sweat', over: (c) => `<path d="M32 4.5 L32 12" stroke="${c.c3}" stroke-width=".8" opacity=".6"/><path d="M27 34 L26 45 M37 34 L38 45" stroke="${c.c2}" stroke-width="1" stroke-linecap="round"/><rect x="25.3" y="44.5" width="1.4" height="2.4" rx=".5" fill="${c.c3}"/><rect x="37.3" y="44.5" width="1.4" height="2.4" rx=".5" fill="${c.c3}"/>` },
    { id: 'kurklu', ad: 'Kürklü parka', over: () => FUR('#efe6d4') },
    { id: 'ayi', ad: 'Ayı kulaklı', under: (c) => `<circle cx="20" cy="8.5" r="4.4" fill="${c.c1}"/><circle cx="44" cy="8.5" r="4.4" fill="${c.c1}"/><circle cx="20" cy="8.5" r="2.2" fill="${c.c2}"/><circle cx="44" cy="8.5" r="2.2" fill="${c.c2}"/>` },
    { id: 'boynuz', ad: 'Boynuzlu', under: () => `<path d="M22 9 Q14 4 15.5 -1.5 Q18 4.5 25 6.5 Z" fill="#efe6d2"/>${mirror('<path d="M22 9 Q14 4 15.5 -1.5 Q18 4.5 25 6.5 Z" fill="#efe6d2"/>')}` },
    { id: 'cizgili', ad: 'Çizgili', over: (c) => `<g clip-path="url(#kapusonKes)"><path d="M10 17 Q32 6 54 17 L54 21.5 Q32 10.5 10 21.5 Z" fill="${c.c2}"/><path d="M10 24 Q32 13 54 24 L54 26 Q32 15 10 26 Z" fill="${c.c2}" opacity=".7"/></g>` },
    { id: 'kesis', ad: 'Keşiş', shape: HOOD_KESIS, over: (c) => `<path d="M17 30 Q20 37 26 38" fill="none" stroke="${c.c3}" stroke-width=".8" opacity=".6"/>${mirror(`<path d="M17 30 Q20 37 26 38" fill="none" stroke="${c.c3}" stroke-width=".8" opacity=".6"/>`)}` },
    { id: 'ninja', ad: 'Ninja', front: (c) => `<path d="M23.5 25.5 Q32 28.5 40.5 25.5 L40.1 28.5 Q37 33 32 33 Q27 33 23.9 28.5 Z" fill="${c.c3}"/><path d="M41 22 Q47 24 50 31 Q45 27 41 25 Z" fill="${c.c3}"/>` },
    { id: 'siperli', ad: 'Siperli yağmurluk', over: (c) => `<path d="M19.5 14.5 Q32 5.5 44.5 14.5 L43.3 16.6 Q32 10 20.7 16.6 Z" fill="${c.c3}"/>` },
  ],
  kadin: [
    { id: 'toka', ad: 'Tokalı', over: () => `<path d="M39.5 11.5 L46.5 8.3 L47.4 10.3 L40.4 13.5 Z" fill="#ffd36b"/><circle cx="43" cy="10.4" r="1" fill="#ff8fb1"/>` },
    { id: 'fiyonk', ad: 'Fiyonklu', over: () => `<path d="M41 5 Q35 -1 32.5 1.5 Q31 6 35 10 Z M41 5 Q47.5 -1.5 50 1.5 Q51 6.5 46.5 10 Z" fill="#ff7aa8" stroke="#c2456f" stroke-width=".7" stroke-linejoin="round"/><path d="M39.6 6 L37.5 13 L39.8 12 L41 14 L42.4 6.2 Z" fill="#ff7aa8" stroke="#c2456f" stroke-width=".5"/><circle cx="41" cy="5.3" r="2" fill="#e85a8c" stroke="#c2456f" stroke-width=".5"/>` },
    // Yuzun kenarlarindan dusen saclar: gozleri (x 27-37) kapatmaz
    { id: 'percem', ad: 'Perçemli parka', front: () => `<path d="M23.8 21 Q24.2 14.6 29.5 13.9 Q25.8 16.5 25.5 23 Q25 28.5 25.9 32.2 Q23.2 28.3 23.8 21 Z" fill="#f2c94c"/>${mirror('<path d="M23.8 21 Q24.2 14.6 29.5 13.9 Q25.8 16.5 25.5 23 Q25 28.5 25.9 32.2 Q23.2 28.3 23.8 21 Z" fill="#f2c94c"/>')}`, over: () => FUR('#fff1f6') },
    { id: 'kedi', ad: 'Kedi kulaklı', under: (c) => `<path d="M18.5 12 L17.5 0.5 L27 6 Z" fill="${c.c1}"/><path d="M19.8 10 L19.4 3.6 L24.6 6.6 Z" fill="#ffb3c8"/>${mirror(`<path d="M18.5 12 L17.5 0.5 L27 6 Z" fill="${c.c1}"/><path d="M19.8 10 L19.4 3.6 L24.6 6.6 Z" fill="#ffb3c8"/>`)}` },
    { id: 'cicek', ad: 'Çiçek tokalı', over: () => `<g transform="translate(42.5 11.5)">${[0, 72, 144, 216, 288].map((a) => `<circle cx="0" cy="-2" r="1.7" fill="#fff4f8" transform="rotate(${a})"/>`).join('')}<circle r="1.2" fill="#ffc94d"/></g>` },
    { id: 'orgu', ad: 'Örgü saçlı', front: () => {
      const braid = (x0, dx) => Array.from({ length: 6 }, (_, i) => `<ellipse cx="${x0 + dx * i}" cy="${33 + i * 3.4}" rx="2" ry="2.1" fill="${i % 2 ? '#8a5733' : '#7a4a2a'}"/>`).join('') + `<path d="M${x0 + dx * 6 - 1.6} 53 L${x0 + dx * 6} 51.2 L${x0 + dx * 6 + 1.6} 53 Z" fill="#ff8fb1"/>`;
      return braid(24, -0.5) + braid(40, 0.5);
    } },
    { id: 'kurdele', ad: 'Kurdeleli', under: (c) => `<path d="M43 31 Q52 40 50.5 53 L47.6 51.5 Q48.6 41 41.5 34 Z" fill="${c.c2}"/><path d="M41 33 Q46 44 43 55 L40.6 53 Q42.8 44 39 35 Z" fill="${c.c2}" opacity=".85"/>`, over: (c) => `<path d="M39 32.5 L44.5 30 L45 34.5 Z" fill="${c.c2}" stroke="${c.c3}" stroke-width=".5"/>` },
    { id: 'ponpon', ad: 'Ponponlu', over: (c) => `<circle cx="32" cy="3.5" r="4.2" fill="${c.c2}" stroke="${c.c2}" stroke-width="1.6" stroke-dasharray=".8 .7"/>` },
    { id: 'tac', ad: 'Taçlı', over: () => `<path d="M26.5 8.5 L27.5 2.5 L30 5.5 L32 1 L34 5.5 L36.5 2.5 L37.5 8.5 Q32 7.2 26.5 8.5 Z" fill="#f4c542" stroke="#b8891c" stroke-width=".5"/><circle cx="32" cy="5.8" r=".8" fill="#ff5d8f"/>` },
    { id: 'kalp', ad: 'Kalp tokalı', over: () => heart(43, 9.5, 1.15, '#ff5d8f') + heart(38.8, 8.2, .6, '#ffb3c8') },
  ],
};

// ---------- ust (govde) ----------
const LEGS = '<path d="M21.5 66 L22.5 79.5 L30.5 79.5 L31.2 70 L32.8 70 L33.5 79.5 L41.5 79.5 L42.5 66 Z" fill="#2a3040"/><path d="M21.5 79.6 Q21.5 77.5 24 77.6 L30.6 77.6 L30.8 80.4 L21.6 80.4 Z M33.2 77.6 L40 77.6 Q42.5 77.5 42.5 79.6 L42.4 80.4 L33.2 80.4 Z" fill="#161a22"/>';
const TORSO = 'M21 35 Q32 32 43 35 Q46.5 38 46.5 46 L45.5 67 L18.5 67 L17.5 46 Q17.5 38 21 35 Z';
const ARMS = (fill) => `<path d="M21 36 Q14.5 40 13.4 57 L17.4 57.6 Q18 46 22.5 41.5 Z" fill="${fill}"/>${mirror(`<path d="M21 36 Q14.5 40 13.4 57 L17.4 57.6 Q18 46 22.5 41.5 Z" fill="${fill}"/>`)}`;
const HANDS = '<circle cx="15.4" cy="58.4" r="2.1" fill="#1d2230"/><circle cx="48.6" cy="58.4" r="2.1" fill="#1d2230"/>';
const buttons = (ys, fill) => ys.map((y) => `<circle cx="32" cy="${y}" r=".8" fill="${fill}"/>`).join('');

export const UST = [
  { id: 'cubbe', ad: 'Cübbe ve pelerin', draw: (c) => `<path d="M14 80 L18 50 Q20 40 32 38 Q44 40 46 50 L50 80 Z" fill="${c.c3}"/><path d="M9 56 Q10 40 20 34 L32 31 L44 34 Q54 40 55 56 Q48 52 44 54 L41 44 L32 46 L23 44 L20 54 Q16 52 9 56 Z" fill="${c.c1}"/><path d="M12 50 Q14 41 21 36 L25 35 Q17 41 15 52 Z" fill="${c.c2}" opacity=".35"/>` },
  { id: 'sweat', ad: 'Kapüşonlu sweat', draw: (c) => `${LEGS}${ARMS(c.c1)}<path d="${TORSO}" fill="${c.c1}"/><path d="M24.5 54 L39.5 54 L41.5 62 L22.5 62 Z" fill="${c.c3}" opacity=".45"/><rect x="18.4" y="64" width="27.2" height="3" rx="1" fill="${c.c3}"/>${HANDS}` },
  { id: 'gomlek', ad: 'Gömlek', draw: (c) => `${LEGS}${ARMS(c.c2)}<path d="${TORSO}" fill="${c.c2}"/><path d="M32 37 L32 67" stroke="${c.c3}" stroke-width=".6" opacity=".5"/>${buttons([51, 56, 61], c.c3)}<path d="M25 34.5 L32 39.5 L29 42.5 Z M39 34.5 L32 39.5 L35 42.5 Z" fill="${c.c1}"/>${HANDS}` },
  { id: 'kazak', ad: 'Kazak', draw: (c) => `${LEGS}${ARMS(c.c1)}<path d="${TORSO}" fill="${c.c1}"/><path d="M18 50 L46 50 M18 53 L46 53" stroke="${c.c2}" stroke-width="1.6"/><path d="M19 51.5 l2 -1.5 l2 1.5 l2 -1.5 l2 1.5 l2 -1.5 l2 1.5 l2 -1.5 l2 1.5 l2 -1.5 l2 1.5 l2 -1.5 l2 1.5 l2 -1.5" fill="none" stroke="${c.c3}" stroke-width=".7"/><rect x="18.4" y="63.5" width="27.2" height="3.5" rx="1" fill="${c.c3}"/><path d="M24 35.2 Q32 39 40 35.2" fill="none" stroke="${c.c3}" stroke-width="2"/>${HANDS}` },
  { id: 'ceket', ad: 'Ceket', draw: (c) => `${LEGS}${ARMS(c.c1)}<path d="${TORSO}" fill="${c.c1}"/><path d="M26.5 35 L32 52 L37.5 35 Z" fill="#eef0f4"/><path d="M26.5 35 L31 50 L28.5 51 L23.5 40 Z M37.5 35 L33 50 L35.5 51 L40.5 40 Z" fill="${c.c3}"/>${buttons([56, 61], c.c3)}<path d="M38.5 58 L43 58" stroke="${c.c3}" stroke-width="1"/>${HANDS}` },
  { id: 'yelek', ad: 'Yelek', draw: (c) => `${LEGS}${ARMS('#ece6da')}<path d="${TORSO}" fill="#ece6da"/><path d="M21 35 Q24 36 26.5 35.5 L32 50 L37.5 35.5 Q40 36 43 35 Q46.5 38 46.5 46 L45.5 67 L18.5 67 L17.5 46 Q17.5 38 21 35 Z" fill="${c.c1}"/>${buttons([53, 57.5, 62], c.c3)}<path d="M21 58 L26 58 M38 58 L43 58" stroke="${c.c3}" stroke-width="1"/>${HANDS}` },
  { id: 'palto', ad: 'Uzun palto', draw: (c) => `<path d="M21.5 74 L22.5 79.5 L30.5 79.5 L31 74 Z M33 74 L33.5 79.5 L41.5 79.5 L42.5 74 Z" fill="#161a22"/>${ARMS(c.c1)}<path d="M21 35 Q32 32 43 35 Q46.5 38 46.8 46 L48 77 L16 77 L17.2 46 Q17.5 38 21 35 Z" fill="${c.c1}"/><path d="M32 40 L32 77" stroke="${c.c3}" stroke-width=".8"/><rect x="17" y="55" width="30" height="3" fill="${c.c3}"/><rect x="30" y="54.5" width="4" height="4" rx=".6" fill="none" stroke="${c.c2}" stroke-width=".8"/>${buttons([45, 63, 69], c.c2)}${HANDS}` },
  { id: 'kolej', ad: 'Kolej ceketi', draw: (c) => `${LEGS}${ARMS(c.c2)}<path d="${TORSO}" fill="${c.c1}"/><path d="M14 54 L17.6 54.5 M46.4 54.5 L50 54" stroke="${c.c1}" stroke-width="1.6"/><rect x="18.4" y="63" width="27.2" height="4" rx="1" fill="${c.c3}"/><path d="M18.5 64.5 L45.5 64.5" stroke="${c.c2}" stroke-width=".8"/><path d="M24 35.2 Q32 38.5 40 35.2" fill="none" stroke="${c.c3}" stroke-width="2"/><circle cx="38.5" cy="50" r="3" fill="${c.c2}"/><path d="M37.2 49 Q38.5 47.6 39.8 49 Q38.5 50 39.8 51.2 Q38.5 52.4 37.2 51" fill="none" stroke="${c.c1}" stroke-width=".8"/>${buttons([45, 51, 57], c.c2)}${HANDS}` },
  { id: 'panco', ad: 'Panço', draw: (c) => `${LEGS}<path d="M32 33 Q37 33 41 35 L53 63 Q53 66 50 66 L14 66 Q11 66 11 63 L23 35 Q27 33 32 33 Z" fill="${c.c1}"/><path d="M14.5 58 L49.5 58" stroke="${c.c2}" stroke-width="2.4"/><path d="M15 58 l2.5 -2 l2.5 2 l2.5 -2 l2.5 2 l2.5 -2 l2.5 2 l2.5 -2 l2.5 2 l2.5 -2 l2.5 2 l2.5 -2 l2.5 2 l2.5 -2 l2.5 2" fill="none" stroke="${c.c3}" stroke-width=".8"/>${Array.from({ length: 13 }, (_, i) => `<path d="M${14 + i * 3} 66 L${14 + i * 3} 69" stroke="${c.c2}" stroke-width=".9"/>`).join('')}` },
  { id: 'hirka', ad: 'Hırka', draw: (c) => `${LEGS}${ARMS(c.c1)}<path d="${TORSO}" fill="${c.c1}"/><path d="M27 35 L32 48 L37 35 Q34 34 32 34 Q30 34 27 35 Z M30 48 L34 48 L34 67 L30 67 Z" fill="${c.c2}"/><path d="M27 35 L31 49 L30 67 M37 35 L33 49 L34 67" fill="none" stroke="${c.c3}" stroke-width="1.2"/>${buttons([53, 58, 63], c.c3)}<rect x="21" y="57" width="6" height="5" rx="1" fill="${c.c3}" opacity=".5"/><rect x="37" y="57" width="6" height="5" rx="1" fill="${c.c3}" opacity=".5"/>${HANDS}` },
];

// ---------- aksesuar ----------
export const AKSESUAR = [
  { id: 'yok', ad: 'Yok', draw: () => '' },
  { id: 'atki', ad: 'Atkı', draw: () => `<path d="M21 34 Q32 39.5 43 34 L43.6 38 Q32 43.5 20.4 38 Z" fill="#d9534f"/><path d="M36 39.5 L38.5 50 L35 50.5 L33.5 40.5 Z" fill="#c2413d"/><path d="M35.2 50.4 L35 52 M36.8 50.2 L36.8 51.8 M38.3 50 L38.6 51.6" stroke="#c2413d" stroke-width=".6"/>` },
  { id: 'papyon', ad: 'Papyon', draw: () => `<path d="M32 38 L27 35.3 L27 40.7 Z M32 38 L37 35.3 L37 40.7 Z" fill="#c0392b"/><rect x="30.8" y="36.8" width="2.4" height="2.4" rx=".6" fill="#8e2a1f"/>` },
  { id: 'rozet', ad: 'Rozet', draw: () => `<circle cx="40" cy="47" r="2.6" fill="#f4c542" stroke="#b8891c" stroke-width=".5"/><path d="M40 45.3 L40.6 46.6 L42 46.7 L40.9 47.6 L41.3 49 L40 48.2 L38.7 49 L39.1 47.6 L38 46.7 L39.4 46.6 Z" fill="#fff6d5"/>` },
  { id: 'kulaklik', ad: 'Kulaklık', draw: () => `<path d="M15.6 21 Q15.6 1.6 32 1.6 Q48.4 1.6 48.4 21" fill="none" stroke="#2b2f36" stroke-width="2.2"/><rect x="12.4" y="17.5" width="5" height="9" rx="2.2" fill="#2b2f36"/><rect x="46.6" y="17.5" width="5" height="9" rx="2.2" fill="#2b2f36"/><rect x="13.4" y="19" width="1.4" height="6" rx=".6" fill="#f0a35e"/>` },
  { id: 'canta', ad: 'Askılı çanta', draw: () => `<path d="M42.5 35.5 L23 60" stroke="#6b4a2b" stroke-width="1.8"/><rect x="16.5" y="57.5" width="10" height="8" rx="1.6" fill="#8a6239"/><path d="M16.5 60 L26.5 60" stroke="#6b4a2b" stroke-width=".8"/><circle cx="21.5" cy="61.8" r=".7" fill="#e6c48a"/>` },
  { id: 'gozluk', ad: 'Gözlük', draw: () => `<circle cx="28.6" cy="23.5" r="2.7" fill="none" stroke="#e8edf5" stroke-width=".7"/><circle cx="35.4" cy="23.5" r="2.7" fill="none" stroke="#e8edf5" stroke-width=".7"/><path d="M31.3 23.2 Q32 22.6 32.7 23.2" fill="none" stroke="#e8edf5" stroke-width=".6"/>` },
  { id: 'kolye', ad: 'Kolye', draw: () => `<path d="M26 36 Q32 42.5 38 36" fill="none" stroke="#f4c542" stroke-width=".7"/><path d="M32 39.6 L33.6 41.6 L32 43.6 L30.4 41.6 Z" fill="#7fd1ff" stroke="#f4c542" stroke-width=".4"/>` },
  { id: 'sal', ad: 'Şal', draw: () => `<path d="M19 36 Q32 30 45 36 L47 44 Q32 39 17 44 Z" fill="#7b5ea7" opacity=".95"/><path d="M17.5 43.6 Q32 38.6 46.5 43.6" fill="none" stroke="#c4b8ec" stroke-width=".7" stroke-dasharray="1 1"/>` },
  { id: 'rozetli_atki', ad: 'Atkı ve rozet', draw: (c, o) => AKSESUAR[1].draw(c, o) + AKSESUAR[3].draw(c, o) },
];

export const VARSAYILAN = { kapuson: 'klasik', kapusonRenk: 'buz', ust: 'cubbe', ustRenk: 'buz', aksesuar: 'yok' };

const byId = (list, id) => list.find((x) => x.id === id);
export const hoods = (cinsiyet) => KAPUSON[cinsiyet === 'kadin' ? 'kadin' : 'erkek'];

// Ozel renk: hazir paletler disinda sahibi istedigi rengi secebilir (#rrggbb). Acik ve koyu tonlar ondan turetilir.
export const isHex = (s) => /^#[0-9a-f]{6}$/i.test(String(s || ''));
export function mix(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}
export const isColor = (k) => Boolean(RENK[k]) || isHex(k);
export const palette = (k) => RENK[k] || (isHex(k) ? { ad: 'Özel', c1: k.toLowerCase(), c2: mix(k, '#ffffff', 0.45), c3: mix(k, '#000000', 0.42) } : RENK.buz);
// Tilsim: gogusteki isik (kimligin parcasi, gunluk kiyafetten bagimsiz; sahibi secer)
export const TILSIM = { kor: '#f0a35e', altin: '#f4c542', ay: '#cfe3ff', deniz: '#4fc3f7', zumrut: '#5fd38d', mor: '#b388ff', gul: '#ff7aa8', kan: '#ff5a4f' };
export const TILSIM_VARSAYILAN = TILSIM.kor;

// Gecersiz parcayi varsayilana cevirir (eski kayitlar, cinsiyet degisimi)
export function normalize(o = {}, cinsiyet = 'erkek') {
  const list = hoods(cinsiyet);
  return {
    kapuson: byId(list, o.kapuson) ? o.kapuson : list[0].id,
    kapusonRenk: isColor(o.kapusonRenk) ? o.kapusonRenk : (cinsiyet === 'kadin' ? 'pembe' : VARSAYILAN.kapusonRenk),
    ust: byId(UST, o.ust) ? o.ust : VARSAYILAN.ust,
    ustRenk: isColor(o.ustRenk) ? o.ustRenk : VARSAYILAN.ustRenk,
    aksesuar: byId(AKSESUAR, o.aksesuar) ? o.aksesuar : 'yok',
  };
}

// Figurun SVG ici (viewBox 0 0 64 84). Pet ve arayuz ayni ciziyi kullanir.
// uid: ayni sayfada birden fazla figur varsa SVG kimlikleri (gradyan, kirpma) cakismasin
export function renderFigure(outfit, cinsiyet = 'erkek', uid = '') {
  const o = normalize(outfit, cinsiyet);
  const h = byId(hoods(cinsiyet), o.kapuson);
  const hc = palette(o.kapusonRenk);
  const uc = palette(o.ustRenk);
  const t = isHex(outfit?.tilsim) ? outfit.tilsim : TILSIM_VARSAYILAN;
  const shape = h.shape || HOOD;
  const svg = `<defs><radialGradient id="kor" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${mix(t, '#ffffff', 0.6)}"/><stop offset=".45" stop-color="${t}"/><stop offset="1" stop-color="${t}" stop-opacity="0"/></radialGradient><clipPath id="kapusonKes"><path d="${shape}"/></clipPath></defs>`
    + '<ellipse class="shadow" cx="32" cy="81" rx="17" ry="2.6" fill="rgba(0,0,0,.28)"/>'
    + '<g class="body">'
    + byId(UST, o.ust).draw(uc, o)
    // Kor (gogusteki isik) kimligin parcasi; kiyafetliyken ayrintilari ortmesin diye biraz kucuk
    + `<circle class="glow" cx="32" cy="45" r="${o.ust === 'cubbe' ? 9 : 6.5}" fill="url(#kor)"/><circle class="ember" cx="32" cy="45" r="2.4" fill="${mix(t, '#ffffff', 0.35)}" style="fill:${mix(t, '#ffffff', 0.35)}"/>`
    + (h.under ? h.under(hc) : '')
    + `<path class="hood" d="${shape}" fill="${hc.c1}" style="fill:${hc.c1}"/>`
    + `<path d="M24 8 Q17.5 12.5 17 23 Q19.5 14 26.5 9.2 Z" fill="${hc.c2}" opacity=".35"/>`
    + `<ellipse cx="32" cy="23" rx="9.2" ry="10.5" fill="none" stroke="${hc.c3}" stroke-width="1.1" opacity=".7"/>`
    + (h.over ? h.over(hc) : '')
    + '<ellipse class="face" cx="32" cy="23" rx="8.3" ry="9.6" fill="#0b0f1c"/>'
    + '<g class="eyes" fill="#ffd9a8"><circle cx="28.6" cy="23.5" r="1.25"/><circle cx="35.4" cy="23.5" r="1.25"/></g>'
    + (h.front ? h.front(hc) : '')
    + byId(AKSESUAR, o.aksesuar).draw(uc, o)
    + '</g>'
    + '<g class="zzz" fill="#b9c8e8" opacity="0"><text x="46" y="14">z</text><text x="52" y="8">z</text></g>';
  return uid ? svg.replace(/(id="|url\(#)(kor|kapusonKes)(?=[")])/g, `$1$2${uid}`) : svg;
}

// Modele verilen kisa katalog (kiyafet_sec yetenegi icin)
export function catalogText(cinsiyet) {
  const line = (list) => list.map((x) => `${x.id} (${x.ad})`).join(', ');
  return `kapuson: ${line(hoods(cinsiyet))}\nust: ${line(UST)}\naksesuar: ${line(AKSESUAR)}\nrenk (kapuson_renk, ust_renk): ${Object.entries(RENK).map(([k, v]) => `${k} (${v.ad})`).join(', ')}`;
}
