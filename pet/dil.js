// Petin Ingilizcesi: Turkce metin anahtardir, karsiligi yoksa Turkcesi kalir. Hem ana surec (require) hem pet sayfasi (script) kullanir.
(() => {
  const EN = {
    "Seneschal'ı aç": 'Open Seneschal', 'Tarayıcıda aç': 'Open in browser', 'Ekranıma bak': 'Look at my screen',
    'Ekranıma bak, ne görüyorsun?': 'Look at my screen, what do you see?', 'Konuş (Ctrl+Alt+Boşluk)': 'Talk (Ctrl+Alt+Space)',
    Odak: 'Focus', Odaklan: 'Focus', 'Odağı bitir': 'End focus', saat: 'h', 'Adımı duyunca dinlesin': 'Listen when its name is called',
    'Dolaşsın': 'Walk around', 'Ne düşündüğünü yazsın (ayrıntılı)': 'Show its thoughts (detailed)',
    'Ekran paylaşımında ve kayıtta görünmesin': 'Hide from screen sharing and recording', Boyut: 'Size', 'Küçük': 'Small', Orta: 'Medium', 'Büyük': 'Large',
    'Köşeye dön': 'Back to the corner', Gizle: 'Hide', 'Göster': 'Show', 'Peti kapat': 'Close the pet',
    'Bağlantıyı kopyala': 'Copy link', Kes: 'Cut', Kopyala: 'Copy', 'Yapıştır': 'Paste', 'Tümünü seç': 'Select all', Yenile: 'Reload',
    'Seneschal · adını dinliyor': 'Seneschal · listening for its name', 'Yeni sürüm hazır': 'New version ready', 'Kurmak için paneli aç.': 'Open the panel to install it.',
    'Buradayım.': "I'm here.", 'Efendim?': 'Yes?', 'Ekranına baktım.': 'I looked at your screen.', 'Sesi yazıya çeviremedim.': "I couldn't transcribe that.",
    "Seneschal'a ulaşamıyorum.": "I can't reach Seneschal.", "Seneschal'a ulaşamıyorum…": "I can't reach Seneschal…",
    'Konuşmak için Ayarlar → Ses → ElevenLabs’te anahtar ve “Konuştuklarımı yazıya çevirsin” gerekli.': 'To talk, add a key and turn on speech to text under Settings → Voice → ElevenLabs.',
    'Yeni bir dosyaya bakıyorum.': "I'm looking at a new file.", 'Üstüme bir bakayım…': 'Let me look at myself…', 'Bir e-posta geldi, bakıyorum.': "An email came in, I'm checking it.",
    'Bir bildirim geldi.': 'A notification came in.', 'Bir WhatsApp mesajı geldi.': 'A WhatsApp message came in.', 'Etrafa bir göz atıyorum.': "I'm looking around.",
    'Kendime bıraktığım nota bakıyorum.': "I'm checking a note I left myself.", 'Gündemime bir bakayım.': 'Let me check my agenda.', 'Bir şey oldu, bakıyorum.': "Something happened, I'm checking.",
    'Bir dosyayı yerine koydum.': 'I put a file in its place.', 'Bir şeyi hafızama yazdım.': 'I remembered something.', 'Sonra bakmak için not aldım.': 'I made a note for later.',
    'Gündemime ekledim.': 'I added it to my agenda.', 'Gündemimi güncelledim.': 'I updated my agenda.', 'Sana bir şey söyledim.': 'I told you something.',
    'Birine yazmayı düşündüm; sana sordum.': 'I thought of writing to someone; I asked you.', 'Bir e-posta taslağı düşündüm; sana sordum.': 'I drafted an email; I asked you.',
    'Bilgisayarda bir şeye baktım.': 'I checked something on the computer.', 'İnternette bir şeye baktım.': 'I looked something up online.', 'Bir sayfa okudum.': 'I read a page.',
    'Bu bilgisayarda mikrofonu açamıyorum.': "I can't open the microphone on this computer.", 'Mikrofon izni yok.': 'No microphone permission.', 'Mikrofonu açamadım.': "I couldn't open the microphone.",
    'Bir şey duymadım.': "I didn't hear anything.", 'Ne dediğini anlayamadım.': "I couldn't make out what you said.", 'Duydum.': 'Got it.', 'Kayıt yarıda kaldı.': 'The recording was cut off.', 'Susuyorum.': "I'm quiet.",
    'Seni dinliyorum…': "I'm listening to you…", 'Dinliyorum…': 'Listening…', 'Bir şey yapmama gerek yok.': 'Nothing for me to do.', 'Söylüyorum.': 'Telling you.', 'Cevap yazdım.': 'I replied.',
    'Seneschal — sürükle; sağ tık: menü': 'Seneschal — drag to move; right-click for menu',
  };
  const PetDil = { dil: 'tr', EN, cevir: (t) => (PetDil.dil === 'en' && Object.hasOwn(EN, t) ? EN[t] : t) };
  if (typeof module === 'object' && module.exports) module.exports = PetDil;
  else globalThis.PetDil = PetDil;
})();
