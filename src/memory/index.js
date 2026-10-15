// Hafiza: Efe'yi taniyan baglam. Cekirdek bilgiler her zaman, digerleri olaya gore aranir.
// Efe'nin tepkileri ("evet", "sacmalama") 'tepki' olarak yazilir ve her muhakemede ders olarak okunur.

const SEED = [
  ['gercek', 'Efe', "Efe bilgisayar mühendisliği öğrencisi, Teknofest takım kaptanı (İHA ve hava savunma). Türkçe konuşur, kısa ve net cevap sever."],
  ['gercek', 'Efe', 'Projeleri: Sagitarius (hava savunma, Python/OpenCV/YOLO), Aquila (İHA yer kontrol istasyonu), Tulpar (asistan), Efsane Koç (TFT), Sofram (yemek planlama), ve sen: Seneschal.'],
  ['tercih', 'iletisim', 'Efe gereksiz bildirimden hoşlanmaz. Önemli değilse sessizce not al; gerçekten önemliyse kısa ve net söyle.'],
  ['tercih', 'yetki', 'Başkasına mesaj, arama, para, hesap, yayın ve silme gibi dışa dönük ya da geri alınamaz işlerde önce Efe’ye sorulur.'],
];

export function seedMemory(store) {
  if (store.get('seeded')) return;
  for (const [kind, subject, text] of SEED) store.remember({ kind, subject, text, core: true, weight: 2 });
  store.set('seeded', true);
}

const fmt = (m) => `#${m.id} [${m.kind}${m.subject ? `/${m.subject}` : ''}] ${m.text}`;

// query: o anki olay(lar)in metni. Doner: modele verilecek hafiza metni
export function memoryContext(store, query, { limit = 12 } = {}) {
  const core = store.coreMemories();
  const seen = new Set(core.map((m) => m.id));
  const related = store.searchMemory(query, limit).filter((m) => !seen.has(m.id));
  related.forEach((m) => seen.add(m.id));
  const lessons = store.memoriesByKind('tepki', 8).filter((m) => !seen.has(m.id));
  const parts = [];
  parts.push(`Temel bilgiler:\n${core.map(fmt).join('\n') || '-'}`);
  if (related.length) parts.push(`Bu durumla ilgili hatırladıkların:\n${related.map(fmt).join('\n')}`);
  if (lessons.length) parts.push(`Efe'nin önceki tepkilerinden dersler:\n${lessons.map(fmt).join('\n')}`);
  return parts.join('\n\n');
}
