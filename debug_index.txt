const API =
  window.location.protocol === "file:" || window.location.origin === "null"
    ? "http://localhost:3000"
    : window.location.origin;



let currentMovie = null;
let currentHeroMovie = null;
let heroMovies = [];

// ===== BROWSE STATE =====
const GENRES = [
  "All",
  "Action",
  "Adventure",
  "Animation",
  "Biography",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Fantasy",
  "History",
  "Horror",
  "Music",
  "Mystery",
  "Romance",
  "Sci-Fi",
  "Sport",
  "Thriller",
  "War",
  "Western",
];
let selectedGenres = [];
let browseSortBy = "download_count";
let browsePage = 1;
let browseMode = true;
let isLoadingMore = false;
let browseMovieCount = 0;
let browseTimeout = null;

// ===== INIT =====
document.addEventListener("DOMContentLoaded", () => {
  // Restore Sidebar State
  if (localStorage.getItem("sidebarCollapsed") === "true") {
    document.querySelector(".sidebar").classList.add("collapsed");
  }
  document.documentElement.classList.remove("init-collapsed");

  // Restore Theme State
  const savedTheme = localStorage.getItem("theme") || "dark";
  document.documentElement.setAttribute("data-theme", savedTheme);
  const themeLabel = document.getElementById("theme-label");
  if (themeLabel) themeLabel.textContent = savedTheme === "dark" ? "Dark Mode" : "Light Mode";

  // Re-enable transitions after initial state is applied
  setTimeout(() => {
    document.body.classList.remove("preload");
  }, 100);

  buildGenreChips();

  // Handle URL search
  const params = new URLSearchParams(window.location.search);
  const q = params.get("search");
  if (q) {
    document.getElementById("searchInput").value = q;
    doSearch();
  } else {
    let didRestore = false;
    try {
      const navEntries = performance.getEntriesByType("navigation");
      const isReload =
        (navEntries.length && navEntries[0].type === "reload") ||
        performance.navigation.type === 1;
      if (!isReload) {
        const storedState = sessionStorage.getItem("browseState");
        if (storedState) {
          const params = JSON.parse(storedState);
          selectedGenres = params.selectedGenres || [];
          browseSortBy = params.browseSortBy || "download_count";

          updateGenreLabel();
          const chips = document
            .getElementById("genreChips")
            .querySelectorAll(".dropdown-item");
          chips.forEach((c) =>
            c.classList.toggle(
              "active",
              selectedGenres.includes(c.dataset.genre),
            ),
          );

          const sortItems = document
            .getElementById("sortDropdown")
            .querySelectorAll(".dropdown-item");
          let sortLabelStr = "Most Popular";
          sortItems.forEach((i) => {
            if (i.dataset.sort === browseSortBy) {
              sortLabelStr = i.textContent;
              i.classList.add("active");
            } else i.classList.remove("active");
          });
          document.getElementById("activeSortLabel").textContent = sortLabelStr;

          const startPage = params.initialPage || 1;
          loadBrowse(true, startPage);
          didRestore = true;
        }
      }
    } catch (e) {}

    try {
      const navEntries = performance.getEntriesByType("navigation");
      const isReload = (navEntries.length && navEntries[0].type === "reload") || performance.navigation.type === 1;

      if (!isReload) {
        const storedState = sessionStorage.getItem("browseState");
        if (storedState) {
          const params = JSON.parse(storedState);
          selectedGenres = params.selectedGenres || [];
          browseSortBy = params.browseSortBy || "download_count";
          const startPage = params.initialPage || 1;

          updateGenreLabel();
          syncDropdownUI();
          loadBrowse(true, startPage);
          didRestore = true;
        }
      }
    } catch (e) {}

    if (!didRestore) {
      // Pick a random seed page for variety on each fresh load
      selectedGenres = []; 
      updateGenreLabel();
      syncDropdownUI();
      
      const randomSeedPage = Math.floor(Math.random() * 10) + 1;
      
      // Save this new seed to session so it stays during navigation
      try {
        sessionStorage.setItem("browseState", JSON.stringify({
          selectedGenres,
          browseSortBy,
          initialPage: randomSeedPage
        }));
      } catch(e) {}

      loadBrowse(true, randomSeedPage);
    }
  }
});

function syncDropdownUI() {
  const chips = document.getElementById("genreChips")?.querySelectorAll(".dropdown-item");
  chips?.forEach(c => {
    const val = c.dataset.genre;
    const isActive = (val === "all" && selectedGenres.length === 0) || (val !== "all" && selectedGenres.includes(val));
    c.classList.toggle("active", isActive);
  });

  const sortItems = document.getElementById("sortDropdown")?.querySelectorAll(".dropdown-item");
  let sortLabelStr = "Most Popular";
  sortItems?.forEach(i => {
    if (i.dataset.sort === browseSortBy) {
      sortLabelStr = i.textContent;
      i.classList.add("active");
    } else i.classList.remove("active");
  });
  const sortLabel = document.getElementById("activeSortLabel");
  if (sortLabel) sortLabel.textContent = sortLabelStr;
}

// Helper to shuffle movies for randomness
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
  const isCollapsed = sidebar.classList.toggle("collapsed");
  localStorage.setItem("sidebarCollapsed", isCollapsed);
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

// ===== DROPDOWNS =====
function toggleDropdown(id) {
  const dropdown = document.getElementById(id);
  const isOpen = dropdown.classList.contains("open");
  document
    .querySelectorAll(".dropdown-content")
    .forEach((d) => d.classList.remove("open"));
  if (!isOpen) dropdown.classList.add("open");
}

document.addEventListener("click", (e) => {
  if (!e.target.closest(".dropdown-wrap")) {
    document
      .querySelectorAll(".dropdown-content")
      .forEach((d) => d.classList.remove("open"));
  }
});

function buildGenreChips() {
  const container = document.getElementById("genreChips");
  if (!container) return;
  container.innerHTML = "";
  GENRES.forEach((g) => {
    const chip = document.createElement("button");
    const val = g === "All" ? "all" : g.toLowerCase();
    const isActive =
      (val === "all" && selectedGenres.length === 0) ||
      (val !== "all" && selectedGenres.includes(val));
    chip.className = "dropdown-item" + (isActive ? " active" : "");
    chip.textContent = g;
    chip.dataset.genre = val;
    chip.onclick = (e) => {
      e.stopPropagation();
      selectGenre(val);
    };
    container.appendChild(chip);
  });
  updateGenreLabel();
}

function updateGenreLabel() {
  const label = document.getElementById("activeGenreLabel");
  if (!label) return;
  if (selectedGenres.length === 0) {
    label.textContent = "All Categories";
  } else if (selectedGenres.length <= 2) {
    label.textContent = selectedGenres
      .map((g) => g.charAt(0).toUpperCase() + g.slice(1))
      .join(", ");
  } else {
    label.textContent = `${selectedGenres.length} Categories`;
  }
}

function selectGenre(genre) {
  if (genre === "all") {
    selectedGenres = [];
  } else {
    const idx = selectedGenres.indexOf(genre);
    if (idx > -1) selectedGenres.splice(idx, 1);
    else selectedGenres.push(genre);
  }

  const chips = document
    .getElementById("genreChips")
    .querySelectorAll(".dropdown-item");
  chips.forEach((c) => {
    const val = c.dataset.genre;
    const isActive = (val === "all" && selectedGenres.length === 0) || (val !== "all" && selectedGenres.includes(val));
    c.classList.toggle("active", isActive);
  });

  updateGenreLabel();
  browseMode = true;
  document.getElementById("searchInput").value = "";
  
  if (browseTimeout) clearTimeout(browseTimeout);
  browseTimeout = setTimeout(() => {
    loadBrowse(true, 1);
  }, 500);
}

function selectSort(val, labelText) {
  browseSortBy = val;
  const items = document
    .getElementById("sortDropdown")
    .querySelectorAll(".dropdown-item");
  items.forEach((i) => i.classList.toggle("active", i.dataset.sort === val));
  document.getElementById("activeSortLabel").textContent = labelText;
  document.getElementById("sortDropdown").classList.remove("open");
  
  if (browseMode) {
    if (browseTimeout) clearTimeout(browseTimeout);
    browseTimeout = setTimeout(() => {
        loadBrowse(true, 1);
    }, 500);
  }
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
    sessionStorage.removeItem("browseState");
    sessionStorage.removeItem("browseCacheObj");
  } else {
    const storedCache = sessionStorage.getItem("browseCacheObj");
    if (storedCache) browseCache = JSON.parse(storedCache);
  }
} catch (e) {}

let browseController = null;

async function loadBrowse(reset = false, forcedPage = null) {
  browseMode = true;
  const grid = document.getElementById("movieGrid");
  const label = document.getElementById("sectionLabel");
  const hero = document.getElementById("heroSection");
  const loadMoreBtn = document.getElementById("loadMoreBtn");

  const genreParam = selectedGenres.join(",") || "all";
  const cacheKey = `browse-${genreParam}-${browseSortBy}-${forcedPage !== null ? forcedPage : browsePage}`;

  if (label)
    label.textContent =
      selectedGenres.length === 0
        ? "All Movies"
        : selectedGenres.length > 2
          ? `${selectedGenres.length} Categories`
          : selectedGenres
              .map((g) => g.charAt(0).toUpperCase() + g.slice(1))
              .join(", ");

  if (reset) {
    browsePage = forcedPage !== null ? forcedPage : 1;
    if (browseCache[cacheKey]) {
      const cached = browseCache[cacheKey];
      setHero(cached.movies.slice(0, Math.min(4, cached.movies.length)));
      renderGrid(cached.movies);
      grid.style.opacity = "1";
      if (loadMoreBtn) {
        const loaded = browsePage * 20;
        loadMoreBtn.style.display =
          loaded < cached.movie_count ? "block" : "none";
        loadMoreBtn.disabled = false;
        loadMoreBtn.textContent = "Load More";
      }
      return;
    }

    // Only show skeletons if grid is empty (first load)
    // Otherwise just dim the grid for a "loading in background" feel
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
    const data = await safeFetch(`browse?genre=${encodeURIComponent(genreParam)}&sort_by=${browseSortBy}&page=${browsePage}&limit=20&t=${timestamp}`);

    const movies = data?.movies || [];
    browseMovieCount = data?.movie_count || 0;

    // Store in Cache
    if (data) {
        browseCache[cacheKey] = data;
        try {
          sessionStorage.setItem("browseCacheObj", JSON.stringify(browseCache));
        } catch (e) {}
    }

    if (reset) {
      grid.style.opacity = "1";
      if (movies.length > 0) {
        // Shuffle the results for a random look
        const shuffled = shuffleArray([...movies]);
        setHero(shuffled.slice(0, Math.min(4, shuffled.length)));
        renderGrid(shuffled);
      } else {
        if (hero) hero.style.display = "none";
        grid.innerHTML =
          '<div class="empty-state"><p>No movies found for this genre.</p></div>';
      }
    } else {
      appendToGrid(movies);
    }

    if (loadMoreBtn) {
      const loaded = browsePage * 20;
      loadMoreBtn.style.display = loaded < browseMovieCount ? "block" : "none";
      loadMoreBtn.disabled = false;
      loadMoreBtn.textContent = "Load More";
    }
  } catch (err) {
    if (err.name !== "AbortError") {
      console.error("Browse error:", err);
      if (reset)
        grid.innerHTML =
          '<div class="empty-state"><p>Failed to load movies.</p></div>';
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
  if (!list || list.length === 0) {
    el.style.display = "none";
    return;
  }
  el.innerHTML = list
    .map(
      (m) => {
        const url = m.type === "tv" ? `viewSuggestion('${m.id}', 'tv')` : `viewSuggestion('${m.id}', 'movie')`;
        return `
                <div class="search-suggestion" onclick="${url}">
                    <svg class="suggestion-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
                    </svg>
                    <div class="suggestion-info">
                        <div class="suggestion-title">${m.title}</div>
                        <span class="suggestion-meta">${m.year}${m.type === 'series' ? ' • Series' : ''}</span>
                        <img src="${m.image}" class="suggestion-img">
                    </div>
                </div>
            `;
      }
    )
    .join("");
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
                    <span>${m.year}</span>
                    <span class="meta-rating">IMDb ${m.rating || "N/A"}</span>
                </div>
            </div>`;
  card.onclick = () => (window.location.href = `movie.html?id=${m.id}`);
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
    const icon = document.getElementById("heroBadgeIcon");
    if (icon) icon.style.opacity = "1";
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
  if (currentHeroMovie)
    window.location.href = `movie.html?id=${currentHeroMovie.id}`;
}
