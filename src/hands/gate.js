// Yetki kapisi: muhakeme ile yetki ayridir (SENESCHAL.md 4.1).
// Zihin ne isterse istesin, her eylem buradan gecer: kademe, "sus" freni, siklik siniri, golge mod, kayit.
import fs from 'node:fs';
import { toolMap } from './tools.js';

// 'sorarak' kademesindeki yetenekler icin mod: golge (sadece raporla) | sor (Efe'ye sor, onayla yap) | izinli
const DEFAULT_PERMS = {
  aciklama: "Bu dosyayı sadece Efe değiştirir. Modlar: golge = yapmaz, 'şunu yapardım' diye raporlar; sor = Efe'ye sorar, onaylarsa yapar; izinli = sormadan yapar.",
  komut_calistir: 'sor',
  baskasina_mesaj: 'golge',
};

const LIMITS = {
  efeye_soyle: { perHour: 4 }, // proaktif bildirim (acil haric); Efe'nin mesajina cevap sayilmaz
  baskasina_mesaj: { perDay: 3 },
};

export class Gate {
  constructor({ store, say, permsFile = null }) {
    this.store = store;
    this.say = say; // (text, {urgency, kind}) => Promise
    this.permsFile = permsFile;
  }

  perms() {
    if (!this.permsFile) return DEFAULT_PERMS;
    try {
      if (!fs.existsSync(this.permsFile)) fs.writeFileSync(this.permsFile, JSON.stringify(DEFAULT_PERMS, null, 2));
      return { ...DEFAULT_PERMS, ...JSON.parse(fs.readFileSync(this.permsFile, 'utf8')) };
    } catch { return DEFAULT_PERMS; }
  }

  get muted() { return Boolean(this.store.get('sus', false)); }
  setMuted(v) { this.store.set('sus', Boolean(v)); }

  // ctx: { event, trigger: 'efe' | 'olay', channel }
  async execute(name, args = {}, ctx = {}) {
    const tool = toolMap.get(name);
    if (!tool) return { ok: false, text: `Böyle bir yetenek yok: ${name}` };
    const tier = typeof tool.tier === 'function' ? tool.tier(args) : tool.tier;
    const base = { event_id: ctx.event?.id ?? null, tool: name, args, tier };
    const fromEfe = ctx.trigger === 'efe';

    if (tier === 'asla') {
      const id = this.store.addAction({ ...base, status: 'engellendi', reason: 'asla kademesi: acil servis/polis kendi kararıyla aranmaz' });
      await this.say(`Bir durum yüzünden acil servis/polis ile iletişimi düşündüm ama bunu asla kendi kararımla yapmam. Ne olduğunu görmek için: eylem #${id}.`, { urgency: 'normal', kind: 'rapor' });
      return { ok: false, text: "ENGELLENDİ: Acil servis/polis asla kendi kararınla aranmaz. Durumu Efe'ye açıkça anlat; gerekirse efeye_soyle ile acil bildir." };
    }
    if (tool.efeOnly && !fromEfe) {
      return { ok: false, text: "Bu yeteneği sadece Efe'nin kendi mesajına cevap verirken kullanabilirsin." };
    }

    // "sus": proaktif bildirimler ve dis dunyaya donuk her sey durur
    const proactiveSpeak = tool.outward === 'efe' && !fromEfe && args.aciliyet !== 'sessiz';
    if (this.muted && (tool.outward === 'baska' || proactiveSpeak)) {
      if (proactiveSpeak) {
        this.store.addMessage({ role: 'seneschal', text: args.mesaj, channel: 'sessiz', urgency: 'sus' });
        return { ok: true, text: "Efe 'sus' dedi: bildirim gönderilmedi, sadece akışa sessiz not düştü." };
      }
      this.store.addAction({ ...base, status: 'engellendi', reason: 'sus freni açık' });
      return { ok: false, text: "Efe 'sus' dedi: dışa dönük eylemler durduruldu." };
    }

    // Siklik siniri
    const lim = LIMITS[name];
    if (lim && !(name === 'efeye_soyle' && (fromEfe || args.aciliyet === 'acil' || args.aciliyet === 'sessiz'))) {
      const since = this.store.now() - (lim.perHour ? 3600e3 : 86400e3);
      const n = this.store.countActions({ tool: name, since, statuses: ['yapildi', 'golge', 'onay_bekliyor'] });
      if (n >= (lim.perHour || lim.perDay)) {
        this.store.addAction({ ...base, status: 'engellendi', reason: 'sıklık sınırı' });
        return { ok: false, text: `Sıklık sınırı: ${name} için son ${lim.perHour ? 'saatte' : 'günde'} ${n} kez kullanıldı. Bekle ya da sessiz not düş.` };
      }
    }

    if (tier === 'serbest') return this.run(tool, args, ctx, base);

    // sorarak
    const risk = tool.risk?.(args);
    let mode = this.perms()[name] || 'golge';
    if (mode === 'izinli' && risk?.level === 'danger') mode = 'sor'; // tehlikeli komutlar hic otomatik yapilmaz
    if (mode === 'izinli') return this.run(tool, args, ctx, base);

    const status = mode === 'sor' ? 'onay_bekliyor' : 'golge';
    const id = this.store.addAction({ ...base, status, reason: args.neden || risk?.reason || null });
    const what = describe(name, args);
    if (status === 'golge') {
      await this.say(`👤 Gölge: ${what}${args.neden ? `\nNeden: ${args.neden}` : ''}\n(Yapmadım. Doğru mu düşünmüşüm? #${id} — "evet #${id}" ya da "saçmalama #${id}")`, { urgency: 'normal', kind: 'rapor', actionId: id });
      return { ok: true, text: `GÖLGE MOD: eylem #${id} yapılmadı, Efe'ye "şunu yapardım" diye raporlandı. Onun tepkisini bekle.` };
    }
    await this.say(`❓ İzin: ${what}${args.neden ? `\nNeden: ${args.neden}` : ''}${risk?.level === 'danger' ? '\n⚠️ Riskli bir işlem.' : ''}\n("evet #${id}" / "hayır #${id}")`, { urgency: 'normal', kind: 'onay', actionId: id });
    return { ok: true, text: `Efe'ye soruldu (eylem #${id}). Onay gelene kadar yapılmayacak.` };
  }

  async run(tool, args, ctx, base) {
    try {
      const out = await tool.run(args, { ...ctx, store: this.store, say: this.say, gate: this });
      const text = String(out ?? 'tamam');
      if (tool.log !== false) this.store.addAction({ ...base, status: 'yapildi', result: text.slice(0, 2000) });
      return { ok: true, text };
    } catch (e) {
      if (tool.log !== false) this.store.addAction({ ...base, status: 'hata', result: e.message });
      return { ok: false, text: `Hata: ${e.message}` };
    }
  }

  // Efe'nin karari: arayuzden ya da mesajindan
  async decide(id, karar) {
    const a = this.store.action(id);
    if (!a) return `#${id} diye bir eylem yok.`;
    if (!['onay_bekliyor', 'golge'].includes(a.status)) return `#${id} zaten "${a.status}".`;
    const tool = toolMap.get(a.tool);
    if (karar !== 'evet') {
      this.store.updateAction(id, { status: 'reddedildi', feedback: 'olumsuz' });
      return `#${id} reddedildi; yapılmadı.`;
    }
    this.store.updateAction(id, { feedback: 'olumlu' });
    try {
      const out = String(await tool.run(a.args, { store: this.store, say: this.say, gate: this }));
      this.store.updateAction(id, { status: 'yapildi', result: out.slice(0, 2000) });
      return `#${id} Efe'nin onayıyla yapıldı: ${out}`;
    } catch (e) {
      this.store.updateAction(id, { status: 'hata', result: e.message });
      return `#${id} denendi ama hata: ${e.message}`;
    }
  }
}

function describe(name, a) {
  if (name === 'baskasina_mesaj') return `${a.kisi} kişisine${a.kanal ? ` (${a.kanal})` : ''} şunu yazardım: "${a.mesaj}"`;
  if (name === 'komut_calistir') return `Şu komutu çalıştırmak istiyorum: ${a.komut}`;
  return `${name} ${JSON.stringify(a)}`;
}
