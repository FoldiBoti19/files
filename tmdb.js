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