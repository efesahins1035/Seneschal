// Kimlik: "Seneschal" bu varligin turunun adi. Her Seneschal dogdugunda adini kendisi koyar.
// Sahibini (adi dahil) tanisirken ogrenir; hicbir sahip koda gomulu degildir.

export function identity(store) {
  return store.get('kimlik', null) || { ad: null, neden: null, dogum: null, sahip: { ad: null } };
}

export const isBorn = (store) => Boolean(identity(store).ad);

export function nameSelf(store, ad, neden) {
  const k = identity(store);
  if (k.ad) throw new Error(`Adın zaten ${k.ad}. Adını bir kez koyarsın.`);
  const raw = String(ad || '').trim().replace(/^["'“”]+|["'“”.!]+$/g, '');
  const clean = raw.charAt(0).toLocaleUpperCase('tr-TR') + raw.slice(1);
  // Seslenilecek bir ad: tek kelime, harflerden olusan, kisa
  if (!/^\p{L}{2,12}$/u.test(clean)) throw new Error('Ad tek kelime, 2-12 harf olmalı; seslenmesi kolay bir insan adı gibi (Jarvis, Mark).');
  // Sahibinin ya da tanidigi birinin adiyla karismamali
  const same = (x) => String(x || '').toLocaleLowerCase('tr-TR') === clean.toLocaleLowerCase('tr-TR');
  if (same(k.sahip?.ad)) throw new Error('Bu sahibinin adı; kendine ayırt edici başka bir ad seç.');
  if (store.allMemories().some((m) => ['kisi', 'iliski'].includes(m.kind) && same(m.subject))) throw new Error('Bu tanıdığın birinin adı; karışır, başka bir ad seç.');
  if (/^seneschal$/i.test(clean)) throw new Error("Seneschal senin türünün adı, senin adın değil. Kendine ait bir ad seç.");
  store.set('kimlik', { ...k, ad: clean, neden: String(neden || '').trim(), dogum: store.now() });
  return clean;
}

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
  const owner = k.sahip?.ad ? `Sahibinin adı ${k.sahip.ad}; ona adıyla hitap et.` : 'Sahibinin adını henüz bilmiyorsun; uygun bir anda sor.';
  if (!k.ad) return `Henüz adın yok. ${owner}`;
  return `Senin adın ${k.ad}. Kendinden bahsederken "ben ${k.ad}" dersin. "Seneschal" senin adın değil, türünün adıdır: "bir Seneschal'ım" diyebilirsin ama "ben Seneschal'im" demezsin.${k.neden ? ` Bu adı kendin seçtin: ${k.neden}` : ''}\n${owner}`;
}
