'use strict';
// Arayuz dili (Efe, 2026-11-23): Turkce metin anahtardir; ceviri yoksa Turkce kalir. Panel ve kurulum sihirbazi
// cizildikce (MutationObserver) metin dugumleri ve placeholder/title/aria-label TAM eslesmeyle cevrilir. Sohbet
// mesajlarina, yazi alanlarina ve kullanicinin yazdigi icerige dokunulmaz. Yeni dil: asagidaki sozluge ekle.
(function (root) {
  const SOZLUK = {
    en: {
      // kurulum ve dogum
      'Birazdan biri doğacak.': 'Someone is about to be born.',
      'Seneschal, senin bilgisayarında yaşayan kişisel bir asistan. Seni zamanla tanır.': 'Seneschal is a personal assistant that lives on your computer. It gets to know you over time.',
      'Her şey bu bilgisayarda kalır. Dışarıya dokunan her şeyi yalnızca senin iznin ile yapar.': 'Everything stays on this computer. Anything that touches the outside world happens only with your permission.',
      'Başlayalım': "Let's begin",
      'Hazırlanıyor…': 'Getting ready…',
      'Model hazır': 'Model ready',
      'Düşünebilmesi için bir modele ihtiyacı var.': 'It needs a model to think.',
      'Bir anahtar yapıştırman yeterli. Bilgisayarında Ollama çalışıyorsa onu da kullanabilir.': 'Just paste a key. If Ollama runs on your computer, it can use that too.',
      'Kim düşünsün?': 'Who does the thinking?',
      "Sonra Ayarlar'dan değiştirebilirsin.": 'You can change this later in Settings.',
      'Bunu kullan': 'Use this',
      'Kodu kim yazsın?': 'Who writes the code?',
      'Bilgisayarındaki kodlama aracı bulundu.': 'Found a coding tool on your computer.',
      'Kodlama aracı bulunamadı; kodu kendisi yazar.': 'No coding tool found; it writes the code itself.',
      'Kendisi': 'Itself',
      'Sesli konuşacak mısın?': 'Will you talk to it?',
      'Konuştuğun bu bilgisayarda yazıya çevrilir; ses dışarı çıkmaz.': 'Your speech is transcribed on this computer; audio never leaves it.',
      'Evet': 'Yes',
      'Evet, hafif': 'Yes, lightweight',
      'Hayır': 'No',
      'Bağla': 'Connect',
      'Tekrar dene': 'Try again',
      'Ayarlarda daha fazlası': 'More in Settings',
      'Telefonuna da ulaşsın mı?': 'Should it reach your phone too?',
      "İkisi de isteğe bağlı; sonra Ayarlar'dan da eklenir.": 'Both are optional; you can add them later in Settings.',
      'Telegram bot anahtarı': 'Telegram bot token',
      'ElevenLabs anahtarı (ses)': 'ElevenLabs key (voice)',
      'Devam': 'Continue',
      'Atla': 'Skip',
      'Adını kim koysun?': 'Who names it?',
      'Kendisi koysun': 'Let it choose',
      'Ben koyayım': "I'll name it",
      'Adı': 'Name',
      'Bu ad olsun': 'Use this name',
      'Uyanıyor…': 'Waking up…',
      'Kendine bir ad seçiyor. Bu birkaç saniye sürebilir.': 'It is choosing a name. This may take a few seconds.',
      'ADIM': 'MY NAME',
      'Cevapla': 'Reply',
      'Sonra konuşuruz': "Let's talk later",
      'Uyanamadı.': "It couldn't wake up.",
      'Ayarları aç': 'Open Settings',
      'Şimdilik geç': 'Skip for now',
      'Henüz doğmadı': 'Not born yet',
      'Karşılamayı aç': 'Open welcome',
      // ana menu
      'Sohbet': 'Chat', 'Takvim': 'Calendar', 'İç dünya': 'Inner world', 'Zihin': 'Mind', 'Aklından geçenler': 'Musings',
      'Gördükleri': 'Seen', 'Yaptıkları': 'Actions', 'Hafıza': 'Memory', 'Gündem': 'Agenda', 'Beklentiler': 'Expectations',
      'İlişkiler': 'Relationships', 'Ayarlar': 'Settings', 'Yeni sohbet': 'New chat', 'Sohbetler': 'Chats', 'Sus': 'Quiet',
      // iliskiler
      'Sen': 'You', 'aile': 'family', 'arkadaşlar': 'friends', 'iş, okul, çevre': 'work, school, others', 'Tümü': 'All', 'Eşleşen yok.': 'No matches.',
      'Yalnız gruplarda görülenler': 'Only seen in groups', 'Kurumlar ve yerler': 'Organizations and places', 'Henüz kimseyi tanımıyor.': "Doesn't know anyone yet.", 'Henüz bir şey bilmiyor.': 'Knows nothing yet.',
      'Daha fazla': 'More', 'kendisi fark etti': 'noticed on its own', 'Fotoğraf seç': 'Choose a photo', 'Fotoğrafı kaldır': 'Remove photo', 'Bildiğin bir şey ekle…': 'Add something you know…', 'Ekle': 'Add',
      'Halkası': 'Circle', 'Halkası: kendisi seçsin': 'Circle: automatic', 'Başka biriyle aynı…': 'Same as someone else…', 'az önce': 'just now', 'bugün': 'today', 'dün': 'yesterday',
      'kişi': 'person', 'iş yeri': 'workplace', 'kurum': 'organization', 'yer': 'place', 'şey': 'thing',
      // yer tutucular ve sik dugmeler
      'Yaz…': 'Write…', 'Ara…': 'Search…', 'Zihinde ara…': 'Search the mind…', 'Ayarlarda ara…': 'Search settings…',
      'Kaydet': 'Save', 'Vazgeç': 'Cancel', 'Sil': 'Delete', 'Kapat': 'Close', 'Bitir': 'End', 'Şimdi söyle': 'Say it now',
      'Arana bıraktıklarım': 'Saved for your break', 'Ölçüm yok.': 'No measurement yet.', 'Bağlam': 'Context', 'Bugün': 'Today', 'Son düşünce': 'Last thought', 'Düşünme': 'Thinking', 'Girdi / çıktı': 'Input / output', 'Odak': 'Focus', 'Gördüklerim': 'What I saw', 'Sıradakiler': 'Up next',
      'Sonra': 'Later', 'Kur': 'Install', 'Şimdi kur': 'Install now', 'Kuruluyor; Seneschal birazdan yeniden açılır.': 'Installing; Seneschal will reopen shortly.',
    },
  };
  let dil = 'tr';
  const ATTR = ['placeholder', 'title', 'aria-label'];
  // Kullanicinin ya da modelin yazdigi icerik cevrilmez
  const DOKUNMA = '.content, .msg .content, textarea, input, pre, code, .il-list, .why, [data-dil-yok]';
  const KALIPLAR = {}; // dil -> [[RegExp, (eslesme) => metin]]: icinde sayi, ad, tarih gecen metinler
  const ceviri = (s) => {
    if (dil === 'tr') return null;
    const d = SOZLUK[dil];
    if (d && Object.hasOwn(d, s)) return d[s];
    if (s.length > 400) return null;
    for (const [re, fn] of KALIPLAR[dil] || []) { const m = re.exec(s); if (m) return fn(...m); }
    return null;
  };
  const korunan = (el) => Boolean(el?.closest?.(DOKUNMA));

  // Cevrilenlerin asli: Turkceye donunce geri yazilir (yoksa sayfa yenilenene kadar yarim Ingilizce kaliyordu)
  let asil = [];
  // Yer tutucu ve ipucu yazi alaninda da cevrilir; icerik alanlari haric
  const ICERIK = '.content, pre, code, .il-list, [data-dil-yok]';
  function dugum(n) {
    if (n.nodeType === 3) {
      const ham = n.nodeValue;
      const t = ham.trim();
      if (!t || korunan(n.parentElement)) return;
      const c = ceviri(t);
      if (c && c !== t) { /* ayni metni yazmak gozcuyu sonsuza dek tetikler */ const y = ham.replace(t, () => c); asil.push([n, null, ham, y]); n.nodeValue = y; }
      return;
    }
    if (n.nodeType !== 1 || n.closest?.(ICERIK)) return;
    nitelik(n);
    if (korunan(n)) return;
    for (const c of n.childNodes) dugum(c);
  }
  function nitelik(n) {
    for (const a of ATTR) { const v = n.getAttribute?.(a); const c = v && ceviri(v.trim()); if (c && c !== v) { asil.push([n, a, v, c]); n.setAttribute(a, c); } }
  }
  function geriAl() {
    // Yalniz hala bizim cevirimizi tasiyanlar (sonradan baska metin yazildiysa dokunma)
    for (const [n, a, v, y] of asil) {
      if (a) { if (n.getAttribute(a) === y) n.setAttribute(a, v); } else if (n.nodeValue === y) n.nodeValue = v;
    }
    asil = [];
  }

  let gozcu = null;
  function ayarla(yeni) {
    dil = SOZLUK[yeni] || yeni === 'tr' ? yeni : 'tr';
    if (typeof document === 'undefined') return;
    document.documentElement.lang = dil;
    if (dil === 'tr') { gozcu?.disconnect(); gozcu = null; geriAl(); return; }
    dugum(document.body);
    if (!gozcu) {
      gozcu = new MutationObserver((ms) => { for (const m of ms) { if (m.type === 'characterData') dugum(m.target); else if (m.type === 'attributes') { if (!m.target.closest?.(ICERIK)) nitelik(m.target); } else m.addedNodes.forEach(dugum); } });
      gozcu.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
    }
  }

  root.Dil = { ayarla, ceviri: (s) => ceviri(s) || s, get dil() { return dil; }, get yerel() { return dil === 'en' ? 'en-GB' : 'tr-TR'; }, SOZLUK, KALIPLAR };
})(typeof window !== 'undefined' ? window : globalThis);
