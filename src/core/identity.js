// Kimlik: "Seneschal" bu varligin turunun adi. Her Seneschal dogdugunda adini kendisi koyar.
// Sahibini (adi dahil) tanisirken ogrenir; hicbir sahip koda gomulu degildir.

export function identity(store) {
  return store.get('kimlik', null) || { ad: null, neden: null, dogum: null, sahip: { ad: null } };
}

export const isBorn = (store) => Boolean(identity(store).ad);

export function nameSelf(store, ad, neden) {
  const k = identity(store);
  if (k.ad) throw new Error(`Adın zaten ${k.ad}. Adını bir kez koyarsın.`);
  const clean = String(ad || '').trim().replace(/^["'“”]+|["'“”.!]+$/g, '');
  if (!clean || clean.length > 30) throw new Error('Ad 1-30 karakter olmalı.');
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
  return `Senin adın ${k.ad}. Bir Seneschal'sın (türünün adı bu; senin adın ${k.ad}).${k.neden ? ` Bu adı kendin seçtin: ${k.neden}` : ''}\n${owner}`;
}
