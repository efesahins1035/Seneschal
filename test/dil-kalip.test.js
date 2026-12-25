import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/dil.js';
import '../public/dil-en.js';

const c = (s) => {
  for (const [re, f] of globalThis.Dil.KALIPLAR.en) { const m = s.match(re); if (m) return s.replace(re, f); }
  return s;
};

test('Ingilizce kaliplar: sayi, tekil/cogul ve ad iceren metinler', () => {
  const bekle = {
    'yarın 09:30': 'tomorrow 09:30', 'Dün · x': 'Yesterday · x', 'Eklendi: kira': 'Added: kira',
    'Hazır · m': 'Ready · m', 'Çalışıyor · m': 'Running · m', 'Giriş yapıldı.': 'Signed in.', 'Bağlı · x': 'Connected · x',
    'Sen yokken 1 şey gördüm.': 'I saw 1 thing while you were away.', '2 kararın bekliyor.': '2 decisions are waiting for you.',
    'Sen yokken 3 şey gördüm, 1 kararın bekliyor.': 'I saw 3 things while you were away; 1 decision is waiting for you.',
    'Sıradaki 4 niyetim var.': 'I have 4 things coming up.', '1 gün': '1 day', '5 dk': '5 min', '%40': '40%',
    'İzin bekliyor: x': 'Waiting for permission: x', 'Son düşünce: 5 token / 2 sn': 'Last thought: 5 tokens / 2 sn',
    "Enzo'ya yaz…": 'Write to Enzo…', 'X alt sayfalarını daralt': 'Collapse X', 'dün 10:00 yedeğini geri yükle': 'Restore the dün 10:00 backup',
    'A yedeğine dönülsün mü?': 'Restore the A backup?', 'önem 7/10': 'importance 7/10', 'web_ara · kayıt 4': 'web_ara · record 4',
    'web_ara · son 30 günde önerilerine 3 doğru, 1 hayır dedin': 'web_ara · last 30 days: you said yes to 3, no to 1',
    'son düşünme 10:00': 'last thought 10:00', '2 günde anıldı · son görülme 3 gün önce · Sohbetten': 'mentioned on 2 days · last seen 3 days ago · from chat',
    'Canlılık %80': 'Vividness 80%', "Asia/Tokyo (bu tarayıcının bölgesi)": "Asia/Tokyo (this browser's region)", 'X: ekle': 'X: add',
    'Her satıra bir klasör. Boş bırakılırsa İndirilenler, Masaüstü ve Belgeler. Şu an: C:\\X': 'One folder per line. If empty: Downloads, Desktop and Documents. Now: C:\\X',
    'X (.env dosyasında tanımlı)': 'X (set in the .env file)', 'Senin sesinden 1 biçim öğrendi.': 'Learned 1 sample of your voice.',
    'Tarayıcıda açtı: x': 'Opened in browser: x', 'Sana bir ekran kurdu: x': 'Built you a screen: x', 'Komut çalıştırdı: x': 'Ran a command: x',
    "Ece'ye mesaj: selam": 'Message to Ece: selam', 'Enzo seçti (10:00): x': 'Enzo chose (10:00): x', 'her pzt, çar': 'every Mon, Wed',
    'X · 1 gün sonra': 'X · in 1 day', 'X · 2 saat 5 dakika sonra': 'X · in 2 h 5 min', '2 saat kaldı': '2 h left', '3 gün geçti': '3 days ago', 'Enzo · 5 Oca doğdu': 'Enzo · born 5 Oca',
  };
  for (const [tr, en] of Object.entries(bekle)) assert.equal(c(tr), en, tr);
  assert.match(c('Hafıza ve sohbetler o ana döner. Şu anki hali de yedeklenir.\nAyarlar ve yetkiler değişmez.'), /^Memory and chats/);
  assert.match(c('Hafıza, konuşmalar ve bütün yedekler silinir.\nAyarlar ve bağlantılar kalır.'), /^Memory, conversations/);
});
