// Kimlik: "Seneschal" bu varligin turunun adi. Her Seneschal dogdugunda adini kendisi koyar; sahibi isterse
// adi kendisi de koyabilir (Efe'nin karari, 2026-11-23). Kimin koydugu kayitta (koyan: 'kendisi' | 'sahibi').
// Sahibini (adi dahil) tanisirken ogrenir; hicbir sahip koda gomulu degildir.

export function identity(store) {
  return store.get('kimlik', null) || { ad: null, neden: null, dogum: null, sahip: { ad: null } };
}

export const isBorn = (store) => Boolean(identity(store).ad);

export function nameSelf(store, ad, neden, { koyan = 'kendisi', yeniden = false } = {}) {
  const k = identity(store);
  const sahip = koyan === 'sahibi';
  // Ad bir kez konur; yalniz sahibi sonradan degistirebilir (renameByOwner)
  if (k.ad && !yeniden) throw new Error(sahip ? `Adı zaten ${k.ad}; ad bir kez konur.` : `Adın zaten ${k.ad}. Adını bir kez koyarsın.`);
  const raw = String(ad || '').trim().replace(/^["'“”]+|["'“”.!]+$/g, '');
  const clean = raw.charAt(0).toLocaleUpperCase('tr-TR') + raw.slice(1);
  // Seslenilecek bir ad: tek kelime, harflerden olusan, kisa
  if (!/^\p{L}{2,12}$/u.test(clean)) throw new Error('Ad tek kelime, 2-12 harf olmalı; seslenmesi kolay bir insan adı gibi (Jarvis, Mark).');
  if (sahip && /^seneschal$/i.test(clean)) throw new Error('Seneschal türün adı; ona kendine ait bir ad ver.');
  // Sahibinin ya da tanidigi birinin adiyla karismamali
  const same = (x) => String(x || '').toLocaleLowerCase('tr-TR') === clean.toLocaleLowerCase('tr-TR');
  if (same(k.sahip?.ad)) throw new Error(sahip ? 'Bu senin adın; seslenince karışır, başka bir ad seç.' : 'Bu sahibinin adı; kendine ayırt edici başka bir ad seç.');
  if (store.allMemories().some((m) => ['kisi', 'iliski'].includes(m.kind) && same(m.subject))) throw new Error(sahip ? 'Bu tanıdığın birinin adı; karışır, başka bir ad seç.' : 'Bu tanıdığın birinin adı; karışır, başka bir ad seç.');
  if (/^seneschal$/i.test(clean)) throw new Error("Seneschal senin türünün adı, senin adın değil. Kendine ait bir ad seç.");
  if (yeniden) {
    if (same(k.ad)) throw new Error(`Adı zaten ${k.ad}.`);
    store.set('kimlik', { ...k, ad: clean, neden: '', koyan: 'sahibi', eskiAdlar: [...new Set([...(k.eskiAdlar || []), k.ad])].slice(-5), adDegisti: store.now() });
    return clean;
  }
  store.set('kimlik', { ...k, ad: clean, neden: String(neden || '').trim(), dogum: store.now(), koyan: sahip ? 'sahibi' : 'kendisi' });
  return clean;
}

// Sahibi adi sonradan degistirir (Efe'nin karari, 2026-12-14). Uyanma kalibrasyonu adla birlikte saklanir (ses.uyanmaAd),
// baska adla ogrenilmisi kullanilmaz. Eski adi anan hafiza kayitlari silinir:
// "adim X, ben X derim" kaydi yeni adla celismesin. Ad tanidik birinin adi olamadigindan (nameSelf) baskasina ait kayit gitmez.
export function renameByOwner(store, ad) {
  const eski = identity(store).ad;
  if (!eski) return nameByOwner(store, ad);
  const yeni = nameSelf(store, ad, '', { koyan: 'sahibi', yeniden: true });
  const katla = (x) => String(x || '').toLocaleLowerCase('tr-TR');
  const kelime = new RegExp(`(^|[^\\p{L}])${katla(eski)}($|[^\\p{L}])`, 'u'); // ad yalniz harf (nameSelf)
  let silinen = 0;
  for (const m of store.allMemories()) if (kelime.test(katla(`${m.subject || ''} ${m.text || ''}`)) && store.forget(m.id)) silinen++;
  return { eski, yeni, silinen };
}

// Sahibinin koydugu ad (dogumda "Adini ben koyayim"): ayni kurallar
export const nameByOwner = (store, ad) => nameSelf(store, ad, '', { koyan: 'sahibi' });

export function setOwnerName(store, ad) {
  const k = identity(store);
  const clean = String(ad || '').trim().slice(0, 40);
  if (!clean) throw new Error('Ad boş olamaz.');
  store.set('kimlik', { ...k, sahip: { ...(k.sahip || {}), ad: clean } });
  return clean;
}

// Modele verilen kimlik bloku
export function identityText(store) {
  const k = identity(store);
  const owner = k.sahip?.ad ? `Sahibinin adı ${k.sahip.ad}.` : 'Sahibinin adını henüz bilmiyorsun; uygun bir anda sor.';
  if (!k.ad) return `Henüz adın yok. ${owner}`;
  return `Senin adın ${k.ad}. Kendinden bahsederken "ben ${k.ad}" dersin. "Seneschal" senin adın değil, türünün adıdır: "bir Seneschal'ım" diyebilirsin ama "ben Seneschal'im" demezsin.${k.koyan === 'sahibi' ? ' Bu adı sana sahibin koydu.' : k.neden ? ` Bu adı kendin seçtin: ${k.neden}` : ''}${k.eskiAdlar?.length ? ` Eski adın ${k.eskiAdlar.at(-1)}; artık kullanmazsın.` : ''}\n${owner}`;
}
