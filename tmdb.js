/* ===== TMDB API réteg =====
   1) Regisztrálj a themoviedb.org-on, majd Settings → API → kérj egy kulcsot.
   2) Másold be a v3 "API Key"-t ide: */
   const TMDB_KEY = "7873cb9478ff5809af6f9d4014fecba3";
   const TMDB = "https://api.themoviedb.org/3";
   const KEP = "https://image.tmdb.org/t/p/"; // + méret (w342, w500, original) + poster_path
   
   async function tmdb(utvonal, param = {}) {
     const url = new URL(TMDB + utvonal);
     url.search = new URLSearchParams({ api_key: TMDB_KEY, language: "hu-HU", ...param });
     const r = await fetch(url);
     if (r.status === 401) throw new Error("Hibás vagy hiányzó TMDB API kulcs (tmdb.js).");
     if (!r.ok) throw new Error("TMDB hiba: " + r.status);
     return r.json();
   }
   
   /* A TMDB mezőit a mi oldalunk nevére fordítjuk, így a többi kód nem változik */
   const film_ = (m, g = []) => ({
     id: m.id,
     cim: m.title,
     ev: (m.release_date || "").slice(0, 4) || "?",
     gids: m.genre_ids || (m.genres || []).map(x => x.id),
     mufaj: (m.genres || (m.genre_ids || []).map(i => g.find(x => x.id === i)).filter(Boolean)).map(x => x.name).join(", ") || "–",
     hossz: m.runtime || null,
     ertek: (m.vote_average || 0) / 2,          // TMDB: 0–10, nálunk: 0–5
     szavazat: m.vote_count || 0,
     leiras: m.overview || "Ehhez a filmhez nincs magyar leírás.",
     poszter: m.poster_path ? KEP + "w500" + m.poster_path : null
   });
   
   let _mufajok;
   const mufajok = () => (_mufajok ??= tmdb("/genre/movie/list").then(d => d.genres));
   
   async function filmLista(utvonal, param) {
     const [d, g] = await Promise.all([tmdb(utvonal, param), mufajok()]);
     return d.results.map(m => film_(m, g));
   }
   
   const nepszeru = () => filmLista("/movie/popular");
   const topFilmek = () => filmLista("/movie/top_rated");
   const felkapott = () => filmLista("/trending/movie/week");
   
   const _cache = new Map();
   function filmAdat(id) {
     if (!_cache.has(id)) _cache.set(id, tmdb("/movie/" + id).then(m => film_(m)));
     return _cache.get(id);
   }
   
   async function keresFilm(q, mufajId, rend) {
     if (q) {
       let l = await filmLista("/search/movie", { query: q, include_adult: false });
       if (mufajId) l = l.filter(f => f.gids.includes(+mufajId));
       const rendez = { ertek: (a, b) => b.ertek - a.ertek, ev: (a, b) => b.ev.localeCompare(a.ev), cim: (a, b) => a.cim.localeCompare(b.cim, "hu") };
       return rendez[rend] ? l.sort(rendez[rend]) : l;
     }
     const param = {
       sort_by: { nepszeru: "popularity.desc", ertek: "vote_average.desc", ev: "primary_release_date.desc", cim: "original_title.asc" }[rend] || "popularity.desc",
       "vote_count.gte": 200, include_adult: false
     };
     if (mufajId) param.with_genres = mufajId;
     if (rend === "ev") param["primary_release_date.lte"] = new Date().toISOString().slice(0, 10);
     return filmLista("/discover/movie", param);
   }

   /* ===== TMDB kiegészítés: színészek, rendezők, személyek =====
   A tmdb.js UTÁN kell betölteni (használja a tmdb(), KEP és film_ elemeit). */
const szemely_ = p => ({
  id: p.id,
  nev: p.name,
  kep: p.profile_path ? KEP + "w185" + p.profile_path : null,
  terulet: p.known_for_department || "",
  szerep: p.character || ""
});

/* Egy film szereplői (szerepnévvel) és rendezői */
async function szereplok(filmId) {
  const d = await tmdb(`/movie/${filmId}/credits`);
  return {
    szereplok: d.cast.slice(0, 12).map(szemely_),
    rendezok: d.crew.filter(c => c.job === "Director").map(szemely_)
  };
}

/* Személykeresés; üres keresésnél a most népszerű emberek jönnek */
async function keresSzemely(q) {
  const d = q ? await tmdb("/search/person", { query: q, include_adult: false }) : await tmdb("/person/popular");
  return d.results.map(szemely_);
}

/* Egy személy adatai + filmjei (színészként és rendezőként) */
async function szemelyAdat(id) {
  const [p, h] = await Promise.all([tmdb("/person/" + id), tmdb(`/person/${id}/movie_credits`)]);
  const mind = [
    ...h.cast.map(m => ({ ...m, szerep: m.character })),
    ...h.crew.filter(m => m.job === "Director").map(m => ({ ...m, szerep: "Rendező" }))
  ];
  const filmek = [...new Map(mind.map(m => [m.id, m])).values()]
    .sort((a, b) => b.popularity - a.popularity).slice(0, 20)
    .map(m => ({ ...film_(m), szerep: m.szerep }));
  return {
    ...szemely_(p),
    kep: p.profile_path ? KEP + "w500" + p.profile_path : null,
    szul: p.birthday, hely: p.place_of_birth, bio: p.biography, filmek
  };
}