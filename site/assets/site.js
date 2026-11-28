// Belgeler sayfasi: okunan basligi icindekilerde isaretle.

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
