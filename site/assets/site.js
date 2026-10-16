// İç sayfalar için küçük davranışlar: bekleme listesi formu ve belgeler içindekiler.

// Bekleme listesi. Henüz bir sunucuya bağlı değil: data-endpoint boşsa kaydı göndermez ve bunu açıkça söyler.
const form = document.querySelector("#liste form");
if (form) {
  const msg = form.querySelector(".form-msg");
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const email = form.email.value.trim();
    msg.classList.remove("err");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      msg.textContent = "Lütfen geçerli bir e-posta adresi girin.";
      msg.classList.add("err");
      form.email.focus();
      return;
    }
    const endpoint = form.dataset.endpoint;
    if (!endpoint) {
      msg.textContent = "Bekleme listesi henüz açılmadı; bu form şu anda kayıt göndermiyor.";
      return;
    }
    const btn = form.querySelector("button");
    btn.disabled = true;
    try {
      const r = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, plan: form.plan.value }) });
      if (!r.ok) throw new Error(r.status);
      msg.textContent = "Listeye eklendiniz. Kullanıma açıldığında bu adrese bilgi göndereceğiz.";
      form.reset();
    } catch {
      msg.textContent = "Kayıt gönderilemedi. Lütfen daha sonra tekrar deneyin.";
      msg.classList.add("err");
    } finally {
      btn.disabled = false;
    }
  });
}

// Belgeler: okunan başlığı içindekilerde işaretle
const links = [...document.querySelectorAll(".toc a")];
if (links.length) {
  const byId = new Map(links.map(a => [a.getAttribute("href").slice(1), a]));
  const seen = new Set();
  const io = new IntersectionObserver(entries => {
    for (const en of entries) en.isIntersecting ? seen.add(en.target.id) : seen.delete(en.target.id);
    const first = [...byId.keys()].find(id => seen.has(id));
    if (first) links.forEach(a => a.classList.toggle("on", a === byId.get(first)));
  }, { rootMargin: "-100px 0px -60% 0px" });
  byId.forEach((_, id) => { const el = document.getElementById(id); if (el) io.observe(el); });
}
