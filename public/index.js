const API =
  window.location.protocol === "file:" || window.location.origin === "null"
    ? "http://localhost:3000"
    : window.location.origin;



let currentMovie = null;
let currentHeroMovie = null;
let heroMovies = [];

// ===== BROWSE STATE =====
let browsePage = 1;
let browseMode = true;
let isLoadingMore = false;

// ===== INIT =====
document.addEventListener("DOMContentLoaded", () => {
  if (localStorage.getItem("sidebarCollapsed") === "true") {
    document.querySelector(".sidebar").classList.add("collapsed");
  }
  document.documentElement.classList.remove("init-collapsed");

  const savedTheme = localStorage.getItem("theme") || "dark";
  document.documentElement.setAttribute("data-theme", savedTheme);
  const themeLabel = document.getElementById("theme-label");
  if (themeLabel) themeLabel.textContent = savedTheme === "dark" ? "Dark Mode" : "Light Mode";

  setTimeout(() => {
    document.body.classList.remove("preload");
  }, 100);

  const params = new URLSearchParams(window.location.search);
  const q = params.get("search");
  if (q) {
    document.getElementById("searchInput").value = q;
    doSearch();
  } else {
    loadBrowse(true, 1);
  }
});

// ===== UTILITIES =====
async function safeFetch(endpoint, options = {}) {
  try {
    const response = await fetch(`${API}/${endpoint}`, options);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (err) {
    if (err.name === 'AbortError') return null;
    console.error(`Fetch error [${endpoint}]:`, err.message);
    return null;
  }
}

function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

// ===== SIDEBAR TOGGLE =====
function toggleSidebar() {
  const sidebar = document.querySelector(".sidebar");
  const main = document.querySelector(".main");
  const isCollapsed = sidebar.classList.toggle("collapsed");
  localStorage.setItem("sidebarCollapsed", isCollapsed);
  if (main) {
    main.style.marginLeft = isCollapsed ? "84px" : "260px";
  }
}

// ===== THEME =====
function toggleTheme() {
  const html = document.documentElement;
  const isDark = html.getAttribute("data-theme") === "dark";
  const newTheme = isDark ? "light" : "dark";
  html.setAttribute("data-theme", newTheme);
  localStorage.setItem("theme", newTheme);

  const label = document.getElementById("theme-label");
  if (label) label.textContent = isDark ? "Light Mode" : "Dark Mode";
}

// ===== BROWSE =====
// --- OPTIMIZED BROWSE LOADING ---
let browseCache = {};
try {
  const navEntries = performance.getEntriesByType("navigation");
  const isReload =
    (navEntries.length && navEntries[0].type === "reload") ||
    performance.navigation.type === 1;
  if (isReload) {
    sessionStorage.removeItem("browseCacheObj");
  } else {
    const storedCache = sessionStorage.getItem("browseCacheObj");
    if (storedCache) browseCache = JSON.parse(storedCache);
  }
} catch (e) { }

let browseController = null;

async function loadBrowse(reset = false, forcedPage = null) {
  browseMode = true;
  const grid = document.getElementById("movieGrid");
  const hero = document.getElementById("heroSection");
  const loadMoreBtn = document.getElementById("loadMoreBtn");

  if (reset) {
    browsePage = forcedPage !== null ? forcedPage : 1;
    const cacheKey = `browse-${browsePage}`;
    if (browseCache[cacheKey]) {
      const cached = browseCache[cacheKey];
      setHero(cached.slice(0, Math.min(4, cached.length)));
      renderGrid(cached);
      grid.style.opacity = "1";
      if (loadMoreBtn) {
        loadMoreBtn.style.display = "block";
        loadMoreBtn.disabled = false;
        loadMoreBtn.textContent = "Load More";
      }
      return;
    }

    if (!grid.innerHTML.trim() || grid.querySelector('.empty-state')) {
      grid.innerHTML = Array(12).fill(`
            <div class="movie-card" style="pointer-events: none;">
                <div class="poster-wrap skeleton"></div>
                <div class="card-info">
                    <div class="card-title skeleton skeleton-text" style="width: 80%;"></div>
                    <div class="card-title skeleton skeleton-text" style="width: 50%;"></div>
                    <div class="card-meta" style="margin-top: 10px;">
                        <span class="skeleton" style="height: 1rem; width: 40px;"></span>
                        <span class="skeleton" style="height: 1rem; width: 60px; border-radius: 12px;"></span>
                    </div>
                </div>
            </div>`).join("");
    } else {
      grid.style.opacity = "0.6";
    }

    if (loadMoreBtn) loadMoreBtn.style.display = "none";
  }

  if (browseController) browseController.abort();
  browseController = new AbortController();

  try {
    const timestamp = Date.now();

    if (reset) {
      window.browseSeedMovie = Math.floor(Math.random() * 12);
    }

    // Cycle randomly within the Top 240 Movies (12 pages of 20)
    const moviePageFetch = ((window.browseSeedMovie + browsePage - 1) % 12) + 1;
    const moviePromise = safeFetch(`browse?sort_by=rating&page=${moviePageFetch}&limit=20&t=${timestamp}`);

    // Generate an authentic Top 250 Series list from TVMaze's massive index
    if (!window.tvTop250) {
      const [page0, page1, page2] = await Promise.all([
        fetch('https://api.tvmaze.com/shows?page=0').then(r => r.ok ? r.json() : []),
        fetch('https://api.tvmaze.com/shows?page=1').then(r => r.ok ? r.json() : []),
        fetch('https://api.tvmaze.com/shows?page=2').then(r => r.ok ? r.json() : [])
      ]);
      const all = [...page0, ...page1, ...page2].filter(s => s.rating && s.rating.average);
      all.sort((a, b) => b.rating.average - a.rating.average); // Sort by highest rating
      window.tvTop250 = shuffleArray(all.slice(0, 250).map(s => ({
        id: s.id,
        title: s.name,
        year: s.premiered ? s.premiered.split('-')[0] : 'N/A',
        rating: s.rating.average,
        genres: s.genres || [],
        image: s.image ? (s.image.original || s.image.medium) : '',
        type: 'tv'
      })));
    }

    const movieData = await moviePromise;
    const excludedGenres = ["music", "musical", "documentary", "concert", "short", "news", "reality-tv", "talk-show", "game-show", "sport", "live"];
    const movies = (movieData?.movies || [])
      .filter(m => !m.genres || !m.genres.some(g => excludedGenres.includes(g.toLowerCase())))
      .slice(0, 12).map(m => ({ ...m, type: 'movie' }));

    const startIdx = ((browsePage - 1) * 12) % 250;
    const tvShows = window.tvTop250.slice(startIdx, startIdx + 12);

    let combined = shuffleArray([...movies, ...tvShows]);

    const cacheKey = `browse-${browsePage}`;
    browseCache[cacheKey] = combined;
    try {
      sessionStorage.setItem("browseCacheObj", JSON.stringify(browseCache));
    } catch (e) { }

    if (reset) {
      grid.style.opacity = "1";
      if (combined.length > 0) {
        setHero(combined.slice(0, Math.min(4, combined.length)));
        renderGrid(combined);
      } else {
        if (hero) hero.style.display = "none";
        grid.innerHTML = '<div class="empty-state"><p>No results found.</p></div>';
      }
    } else {
      appendToGrid(combined);
    }

    if (loadMoreBtn) {
      loadMoreBtn.style.display = "block";
      loadMoreBtn.disabled = false;
      loadMoreBtn.textContent = "Load More";
    }
  } catch (err) {
    if (err.name !== "AbortError") {
      console.error("Browse error:", err);
      if (reset)
        grid.innerHTML = '<div class="empty-state"><p>Failed to load.</p></div>';
    }
  }
}

async function loadMore() {
  if (isLoadingMore) return;
  isLoadingMore = true;
  const btn = document.getElementById("loadMoreBtn");
  btn.disabled = true;
  btn.textContent = "Loading...";
  browsePage++;
  await loadBrowse(false);
  isLoadingMore = false;
}

// --- OPTIMIZED SEARCH SUGGESTIONS ---
const searchCache = {};
let searchDebounce = null;
let searchController = null;

async function handleSearchInput() {
  clearTimeout(searchDebounce);
  const q = document.getElementById("searchInput").value.trim();
  const suggestionsEl = document.getElementById("searchSuggestions");

  if (q.length < 2) {
    suggestionsEl.style.display = "none";
    return;
  }

  // Check Cache
  if (searchCache[q]) {
    renderSuggestions(searchCache[q]);
    return;
  }

  searchDebounce = setTimeout(async () => {
    // Cancel parallel / pending requests
    if (searchController) searchController.abort();
    searchController = new AbortController();

    try {
      // Parallel fetch for movies and TV shows
      const moviePromise = fetch(`${API}/suggestions?q=${encodeURIComponent(q)}`, {
        signal: searchController.signal,
      }).then(res => res.ok ? res.json() : []);

      const tvPromise = fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`, {
        signal: searchController.signal,
      }).then(res => res.ok ? res.json() : []);

      const [movies, tvResults] = await Promise.all([moviePromise, tvPromise]);

      const tvshows = tvResults.slice(0, 3).map(res => ({
        id: res.show.id,
        title: res.show.name,
        year: res.show.premiered ? res.show.premiered.split("-")[0] : "N/A",
        image: res.show.image ? res.show.image.medium : "",
        type: "tv"
      }));

      const combined = [...(movies || []).slice(0, 3), ...tvshows];
      searchCache[q] = combined;
      renderSuggestions(combined);
    } catch (err) {
      if (err.name !== "AbortError") console.error("Search error:", err);
    }
  }, 300);
}

function renderSuggestions(list) {
  const el = document.getElementById("searchSuggestions");
  const q = document.getElementById("searchInput").value.trim();
  
  if (!q) {
    el.style.display = "none";
    return;
  }

  const directSearchHtml = `
      <div class="search-suggestion" onclick="window.location.href='search.html?q=${encodeURIComponent(q)}'">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-dim); flex-shrink: 0;">
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
          </svg>
          <div class="suggestion-info">
              <div class="suggestion-title">Search for "${q}"</div>
          </div>
      </div>
  `;

  if (!list || list.length === 0) {
    el.innerHTML = directSearchHtml;
    el.style.display = "block";
    return;
  }

  const listHtml = list
    .sort((a, b) => (b.rating || 0) - (a.rating || 0))
    .map((m) => {
      const url = m.type === "tv" ? `series.html?id=${m.id}` : `movie.html?id=${m.id}`;
      return `
          <div class="search-suggestion" onclick="window.location.href='${url}'">
              <div class="suggestion-info">
                  <div class="suggestion-title">${m.title}</div>
                  <span class="suggestion-meta">${m.year}${m.type === 'tv' ? ' • Series' : ' • Movie'}${m.rating ? ' • IMDb ' + m.rating : ''}</span>
              </div>
          </div>
      `;
    })
    .join("");

  el.innerHTML = directSearchHtml + listHtml;
  el.style.display = "block";
}

window.viewSuggestion = (id, type) => {
  document.getElementById("searchSuggestions").style.display = "none";
  const url = type === "tv" ? `movie.html?id=${id}&type=tv` : `movie.html?id=${id}`;
  window.location.href = url;
};

document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-bar")) {
    document.getElementById("searchSuggestions").style.display = "none";
  }
});

async function doSearch() {
  document.getElementById("searchSuggestions").style.display = "none";
  const q = document.getElementById("searchInput").value.trim();
  if (q) window.location.href = `search.html?q=${encodeURIComponent(q)}`;
}

// ===== GRID RENDERING =====
function makeCard(m) {
  const card = document.createElement("div");
  card.className = "movie-card";
  card.innerHTML = `
            <div class="poster-wrap">
                <img src="${m.image}" alt="${m.title}" title="${m.title}" loading="lazy" onerror="this.src='https://placehold.co/300x450/1e1f23/888?text=No+Poster'">
                <div class="card-play-overlay">
                    <div class="play-circle">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>
                    </div>
                </div>
            </div>
            <div class="card-info">
                <div class="card-title">${m.title}</div>
                <div class="card-meta">
                    <span>${m.year}${m.type === 'tv' ? ' • Series' : ' • Movie'}</span>
                    <span class="meta-rating">IMDb ${m.rating || "N/A"}</span>
                </div>
            </div>`;
  const targetUrl = m.type === 'tv' ? `series.html?id=${m.id}` : `movie.html?id=${m.id}`;
  card.onclick = () => (window.location.href = targetUrl);
  return card;
}

function renderGrid(movies) {
  const grid = document.getElementById("movieGrid");
  grid.innerHTML = "";
  movies.forEach((m) => grid.appendChild(makeCard(m)));
}

function appendToGrid(movies) {
  const grid = document.getElementById("movieGrid");
  movies.forEach((m) => grid.appendChild(makeCard(m)));
}

// ===== HERO =====
function setHero(movies) {
  const heroSec = document.getElementById("heroSection");
  if (heroSec) heroSec.classList.remove("skeleton");

  heroMovies = movies;
  setHeroMovie(movies[0], 0);
  const thumbsEl = document.getElementById("heroThumbs");
  if (!thumbsEl) return;
  thumbsEl.innerHTML = "";
  movies.forEach((m, i) => {
    const th = document.createElement("div");
    th.className = "hero-thumb" + (i === 0 ? " active" : "");
    th.onclick = (e) => {
      e.stopPropagation();
      setHeroMovie(m, i);
    };
    th.innerHTML = `<img src="${m.image}" alt="${m.title}" onerror="this.src=''">`;
    thumbsEl.appendChild(th);
  });
  if (heroSec) heroSec.style.display = "block";
}

function setHeroMovie(m, idx) {
  const bg = document.getElementById("heroBg");
  const tit = document.getElementById("heroTitle");
  const sub = document.getElementById("heroSubtitle");
  const rat = document.getElementById("heroRating");

  if (bg) {
    bg.src = m.background || m.image;
    bg.onload = () => (bg.style.opacity = "1");

    // Apply blur exactly like series details if it's a TV show
    if (m.type === 'tv') {
      bg.style.filter = "brightness(0.8) blur(10px)";
      bg.style.transform = "scale(1.1)";
    } else {
      bg.style.filter = "";
      bg.style.transform = "";
    }
  }
  if (tit) {
    tit.textContent = m.title;
    tit.classList.remove("skeleton", "skeleton-text");
    tit.style.height = "auto";
    tit.style.width = "auto";
  }
  if (sub) {
    sub.textContent = (m.genres || []).join(" • ");
    sub.classList.remove("skeleton", "skeleton-text");
    sub.style.height = "auto";
    sub.style.width = "auto";
  }
  if (rat) {
    rat.textContent = `IMDb ${m.rating}`;
    rat.classList.remove("skeleton", "skeleton-text");
    rat.style.height = "auto";
    rat.style.width = "auto";
  }

  const badge = document.getElementById("heroBadge");
  if (badge) {
    badge.classList.remove("skeleton", "skeleton-text");
    badge.style.color = "";
    badge.style.width = "";
    
    // Dynamic series/movie badge injection
    badge.innerHTML = `
        <svg width="10" height="10" viewBox="0 0 10 10" fill="#fff" id="heroBadgeIcon" style="opacity: 1;">
            <circle cx="5" cy="5" r="5" />
        </svg>
        ${m.type === 'tv' ? 'Series' : 'Movie'}
    `;
  }

  const lang = document.getElementById("heroLang");
  if (lang) {
    lang.classList.remove("skeleton", "skeleton-text");
    lang.style.color = "";
    lang.style.height = "auto";
    lang.style.width = "auto";
  }

  const btn = document.getElementById("heroWatchBtn");
  if (btn) {
    btn.classList.remove("skeleton");
    btn.style.color = "";
    const icon = document.getElementById("heroWatchIcon");
    if (icon) icon.style.opacity = "1";
  }

  currentHeroMovie = m;
  document
    .querySelectorAll(".hero-thumb")
    .forEach((t, i) => t.classList.toggle("active", i === idx));
}

function heroWatch() {
  if (currentHeroMovie) {
    const targetUrl = currentHeroMovie.type === 'tv' ? `series.html?id=${currentHeroMovie.id}` : `movie.html?id=${currentHeroMovie.id}`;
    window.location.href = targetUrl;
  }
}
