/* ===== Segédfüggvények ===== */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const db = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
const user = () => db.get("felhasznalo", null);
const ertekelesek = () => db.get("ertekelesek", {});
const lista = () => db.get("lista", []);
const velemenyek = () => db.get("velemenyek", {});
const csill = n => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));
const hatter = f => f.poszter ? `style="background-image:url('${f.poszter}')"` : "";
const poszter = f => `<a class="poszter" href="film.html?id=${f.id}">${f.poszter ? `<img src="${f.poszter}" alt="" loading="lazy">` : ""}<span class="poszter-ertek">★ ${f.ertek.toFixed(1)}</span><span class="poszter-cim">${esc(f.cim)}</span></a>`;
const kartya = f => `<a class="film-kartya" href="film.html?id=${f.id}"><div class="mini" ${hatter(f)}></div><div><h3>${esc(f.cim)}</h3><p>${f.ev} • ${esc(f.mufaj)}</p><p class="csill">${csill(f.ertek)}</p></div></a>`;
const ures = s => `<p class="ures">${s}</p>`;

/* Betöltés + hibakezelés: kiírja, hogy "Betöltés...", hiba esetén az üzenetet */
async function betolt(elem, fv) {
  elem.innerHTML = ures("Betöltés...");
  try { await fv(); } catch (e) { elem.innerHTML = ures("Hiba: " + esc(e.message)); }
}

/* ===== Közös fejléc és lábléc ===== */
function fejlec() {
  const u = user(), o = document.body.dataset.oldal;
  const l = [["index","Főoldal"],["kereses","Keresés"],["profil","Profil"],["megnezendo","Megnézendő"]];
  $("#fejlec").outerHTML = `<header class="fejlec"><a class="logo" href="index.html">Filmesoldal</a>
    <nav class="menu"><ul>${l.map(([k, n]) => `<li><a href="${k}.html"${k === o ? ' aria-current="page"' : ""}>${n}</a></li>`).join("")}</ul></nav>
    <a class="profilkep" href="${u ? "profil" : "belepes"}.html" title="${u ? esc(u) : "Belépés"}">${u ? esc(u[0].toUpperCase()) : "?"}</a></header>`;
  document.body.insertAdjacentHTML("beforeend", '<footer class="lablec">© 2026 Filmesoldal • A filmadatokat a TMDB szolgáltatja, de a TMDB nem támogatja és nem hitelesíti ezt az oldalt.</footer>');
}

/* ===== Főoldal ===== */
async function index() {
  const hero = $("#hero");
  const sor = (id, fv) => betolt($(id), async () => {
    $(id).innerHTML = (await fv()).map(poszter).join("");
  });

  betolt(hero, async () => {
    const l = (await felkapott()).slice(0, 5);
    const k = l[Math.floor(Math.random() * l.length)];
    hero.style.backgroundImage = `url('${k.hatterkep || k.poszter}')`;
    hero.innerHTML = `<div class="hero-tartalom">
      <p class="hero-cimke">Felkapott a héten</p>
      <h2>${esc(k.cim)}</h2>
      <p class="meta">${k.ev} • ${esc(k.mufaj)}</p>
      <p class="leiras">${esc(k.leiras.slice(0, 220))}${k.leiras.length > 220 ? "…" : ""}</p>
      <p class="csill">${csill(k.ertek)} ${k.ertek.toFixed(1)}</p>
      <a class="gomb" href="film.html?id=${k.id}">Részletek</a>
    </div>`;
  });

  sor("#felkapott", felkapott);
  sor("#nepszeru", nepszeru);
  sor("#toplista", topFilmek);
}

/* ===== Keresés ===== */
async function kereses() {
  const q = $("#q"), m = $("#mufaj"), r = $("#rend"), out = $("#talalatok");
  try { (await mufajok()).forEach(x => m.add(new Option(x.name, x.id))); } catch {}
  const frissit = () => betolt(out, async () => {
    const l = await keresFilm(q.value.trim(), m.value, r.value);
    out.innerHTML = l.length ? l.map(poszter).join("") : ures("Nincs találat.");
  });
  let idozito;
  q.addEventListener("input", () => { clearTimeout(idozito); idozito = setTimeout(frissit, 400); });
  [m, r].forEach(e => e.addEventListener("input", frissit));
  frissit();
}

/* ===== Film oldal ===== */
async function film() {
  const id = +new URLSearchParams(location.search).get("id"), r = $("#reszletek");
  let f;
  try { f = await filmAdat(id); } catch (e) { r.innerHTML = ures("A film nem található vagy hiba történt: " + esc(e.message)); $("#velemeny-blokk").hidden = true; return; }
  document.title = f.cim + " – Filmesoldal";
  const belep = () => { if (user()) return true; location.href = "belepes.html"; return false; };
  const rajz = () => {
    const s = ertekelesek()[id] || 0, listan = lista().includes(id);
    r.innerHTML = `<div class="film-fo"><div class="nagy-poszter" ${hatter(f)}></div><div>
      <h2>${esc(f.cim)}</h2><p class="meta">${f.ev} • ${esc(f.mufaj)}${f.hossz ? " • " + f.hossz + " perc" : ""}</p><p class="leiras">${esc(f.leiras)}</p>
      <p class="csill">${csill(f.ertek)} ${f.ertek.toFixed(1)} <span class="meta">(${f.szavazat} szavazat, TMDB)</span></p>
      <div class="sajat"><span>Értékelésed:</span><div class="csillag-input">${[1,2,3,4,5].map(i => `<button type="button" data-n="${i}" class="${i <= s ? "be" : ""}" aria-label="${i} csillag">★</button>`).join("")}</div></div>
      <button type="button" class="gomb" id="listagomb">${listan ? "Eltávolítás a listáról" : "Megnézendő listára"}</button></div></div>`;
  };
  const velemenyRajz = () => {
    const v = velemenyek()[id] || [];
    $("#velemenyek").innerHTML = v.length ? v.map(x => `<article class="velemeny"><strong>${esc(x.nev)}</strong> <span class="csill">${x.csill ? csill(x.csill) : ""}</span><p>${esc(x.szoveg)}</p></article>`).join("") : ures("Még nincs vélemény.");
  };
  r.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b || !belep()) return;
    if (b.dataset.n) {
      const o = ertekelesek(), n = +b.dataset.n;
      if (o[id] === n) delete o[id]; else o[id] = n;
      db.set("ertekelesek", o);
    } else if (b.id === "listagomb") {
      const l = lista(), i = l.indexOf(id);
      if (i < 0) l.push(id); else l.splice(i, 1);
      db.set("lista", l);
    }
    rajz();
  });
  $("#velemenyurlap").addEventListener("submit", e => {
    e.preventDefault();
    if (!belep()) return;
    const v = velemenyek();
    (v[id] = v[id] || []).unshift({ nev: user(), csill: ertekelesek()[id] || 0, szoveg: $("#szoveg").value.trim() });
    db.set("velemenyek", v);
    e.target.reset();
    velemenyRajz();
  });
  rajz(); velemenyRajz();
}

/* ===== Megnézendő ===== */
function megnezendo() {
  const out = $("#lista");
  const rajz = () => betolt(out, async () => {
    const l = await Promise.all(lista().map(filmAdat));
    out.innerHTML = l.length ? l.map(f => `<div class="sor">${kartya(f)}<button type="button" class="gomb kicsi" data-id="${f.id}">Törlés</button></div>`).join("") : ures("A listád még üres. Adj hozzá filmeket a film oldalán!");
  });
  out.addEventListener("click", e => {
    const b = e.target.closest("button[data-id]");
    if (b) { db.set("lista", lista().filter(i => i !== +b.dataset.id)); rajz(); }
  });
  rajz();
}

/* ===== Profil ===== */
function profil() {
  const u = user();
  if (!u) { location.replace("belepes.html"); return; }
  const e = ertekelesek(), ids = Object.keys(e);
  $("#nev").textContent = u;
  $("#avatar").textContent = u[0].toUpperCase();
  $("#filmszam").textContent = ids.length;
  $("#listaszam").textContent = lista().length;
  const d = [1,2,3,4,5].map(n => ids.filter(i => e[i] === n).length), max = Math.max(1, ...d);
  $("#oszlopok").innerHTML = d.map((n, i) => `<div class="oszlop" style="--magassag:${Math.max(8, n / max * 100)}%" title="${i + 1} csillag: ${n} film"></div>`).join("");
  betolt($("#poszterek"), async () => {
    const l = await Promise.all(ids.slice(-4).reverse().map(i => filmAdat(+i)));
    $("#poszterek").innerHTML = l.length ? l.map(poszter).join("") : ures("Még nem értékeltél filmet.");
  });
  $("#kilep").addEventListener("click", () => { db.del("felhasznalo"); location.href = "index.html"; });
}

/* ===== Belépés ===== */
function belepes() {
  $("#urlap").addEventListener("submit", e => {
    e.preventDefault();
    const n = $("#felhasznalonev").value.trim();
    if (n.length < 2) { $("#hiba").textContent = "A név legalább 2 karakter legyen."; return; }
    db.set("felhasznalo", n);
    location.href = "profil.html";
  });
}

const OLDALAK = { index, kereses, film, megnezendo, profil, belepes };
document.addEventListener("DOMContentLoaded", () => { fejlec(); OLDALAK[document.body.dataset.oldal]?.(); });