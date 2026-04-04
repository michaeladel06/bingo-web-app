const API =
  window.location.protocol === "file:" || window.location.origin === "null"
    ? "http://localhost:3000"
    : window.location.origin;

const GENRES = [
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

let currentGenre = "all";
let currentSort = "download_count";
let initialQuery = new URLSearchParams(window.location.search).get("q") || "";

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

// ===== SAFE FETCH =====
const safeFetch = async (endpoint) => {
  try {
    const res = await fetch(`${API}/${endpoint}`);
    if (res.ok) return await res.json();
    throw new Error();
  } catch (err) {
    const proxy = "https://api.allorigins.win/raw?url=";
    const yts = "https://yts.mx/api/v2/list_movies.json?";
    const p = new URLSearchParams(endpoint.split("?")[1]);
    const q = p.get("q");
    const g = p.get("genre");
    const s = p.get("sort_by");
    const order = s === "title" ? "asc" : "desc";

    const params = new URLSearchParams({
      query_term: q,
      genre: g === "all" ? "" : g || "",
      sort_by: s || "download_count",
      order_by: order,
      limit: 40,
    });

    const res2 = await fetch(
      proxy + encodeURIComponent(yts + params.toString()),
    );
    const json = await res2.json();
    if (!json.data || !json.data.movies) return [];
    return json.data.movies.map((m) => ({
      id: m.id,
      title: m.title,
      year: m.year,
      rating: m.rating,
      image: m.medium_cover_image,
      small_image: m.small_cover_image,
    }));
  }
};

// --- OPTIMIZED SUGGESTIONS ---
const suggestionCache = {};
let suggestionController = null;
let searchDebounce = null;

async function handleSearchInput() {
  clearTimeout(searchDebounce);
  const q = document.getElementById("searchInput").value.trim();
  const suggestionsEl = document.getElementById("searchSuggestions");
  if (q.length < 2) {
    suggestionsEl.style.display = "none";
    return;
  }

  if (suggestionCache[q]) {
    renderSuggestions(suggestionCache[q]);
    return;
  }

  searchDebounce = setTimeout(async () => {
    if (suggestionController) suggestionController.abort();
    suggestionController = new AbortController();

    try {
      // Parallel fetch for movies and TV shows
      const moviePromise = fetch(`${API}/suggestions?q=${encodeURIComponent(q)}`, {
        signal: suggestionController.signal,
      }).then(res => res.ok ? res.json() : []);

      const tvPromise = fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`, {
        signal: suggestionController.signal,
      }).then(res => res.ok ? res.json() : []);

      const [movies, tvResults] = await Promise.all([moviePromise, tvPromise]);
      
      const tvshows = tvResults.slice(0, 4).map(res => ({
        id: res.show.id,
        title: res.show.name,
        year: res.show.premiered ? res.show.premiered.split("-")[0] : "N/A",
        image: res.show.image ? res.show.image.medium : "",
        type: "tv"
      }));

      let combined = [...(movies || []).slice(0, 4), ...tvshows];
      suggestionCache[q] = combined;
      renderSuggestions(combined);
    } catch (e) {
      if (e.name !== "AbortError") suggestionsEl.style.display = "none";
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

function doSearch() {
  const q = document.getElementById("searchInput").value.trim();
  if (q) window.location.href = `search.html?q=${encodeURIComponent(q)}`;
}

// Close suggestions on outside click
document.addEventListener("click", (e) => {
  if (!e.target.closest(".topbar-search-bar")) {
    document.getElementById("searchSuggestions").style.display = "none";
  }
  if (!e.target.closest(".dropdown-wrap")) {
    document
      .querySelectorAll(".dropdown-content")
      .forEach((c) => c.classList.remove("open"));
  }
});

// ===== INIT =====
async function init() {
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
  if (!initialQuery) {
    document.getElementById("movieGrid").innerHTML =
      '<div class="empty-state">What movie are you looking for today?</div>';
    document.getElementById("searchTerm").textContent = "";
    return;
  }
  document.getElementById("searchInput").value = initialQuery;
  document.getElementById("searchTerm").textContent = `"${initialQuery}"`;
  loadResults();
}

// --- OPTIMIZED RESULTS LOADING ---
const resultsCache = {};
let resultsController = null;

async function loadResults() {
  const cacheKey = `${initialQuery}-${currentGenre}-${currentSort}`;
  const grid = document.getElementById("movieGrid");

  if (resultsCache[cacheKey]) {
    renderGrid(resultsCache[cacheKey]);
    return;
  }

  grid.innerHTML = Array(12)
    .fill(
      `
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
                </div>`,
    )
    .join("");

  if (resultsController) resultsController.abort();
  resultsController = new AbortController();

  try {
    const endpoint = `search?q=${encodeURIComponent(initialQuery)}&genre=${currentGenre}&sort_by=${currentSort}`;
    
    // Parallel fetch for movies and TV shows
    const moviePromise = fetch(`${API}/${endpoint}`, {
      signal: resultsController.signal,
    }).then(res => res.ok ? res.json() : []);

    const tvPromise = fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(initialQuery)}`, {
      signal: resultsController.signal,
    }).then(res => res.ok ? res.json() : []);

    const [movieResults, tvResults] = await Promise.all([moviePromise, tvPromise]);

    const tvData = tvResults.map(res => ({
      id: res.show.id,
      title: res.show.name,
      year: res.show.premiered ? res.show.premiered.split("-")[0] : "N/A",
      rating: res.show.rating ? res.show.rating.average : "N/A",
      image: res.show.image ? res.show.image.medium : "",
      type: "tv"
    }));

    let combined = [...(movieResults || []), ...tvData];

    if (combined && combined.length > 0) {
      combined.sort((a, b) => {
        if (currentSort === "rating") return (b.rating || 0) - (a.rating || 0);
        if (currentSort === "year") return (b.year || 0) - (a.year || 0);
        if (currentSort === "title") return a.title.localeCompare(b.title);
        return 0;
      });
    }

    resultsCache[cacheKey] = combined;
    renderGrid(combined);
  } catch (e) {
    if (e.name !== "AbortError") {
      grid.innerHTML = '<div class="empty-state">Failed to load results.</div>';
    }
  }
}

function renderGrid(movies) {
  const grid = document.getElementById("movieGrid");
  if (!movies || movies.length === 0) {
    grid.innerHTML =
      '<div class="empty-state">No movies found. Try adjusting your filters!</div>';
    return;
  }
  grid.innerHTML = "";
  movies.forEach((m) => {
    const card = document.createElement("div");
    card.className = "movie-card";
    card.innerHTML = `
                    <div class="poster-wrap">
                        <img src="${m.image}" alt="${m.title}" loading="lazy" onerror="this.src='https://placehold.co/300x450/1e1f23/888?text=No+Poster'">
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
    const url = m.type === "tv" ? `movie.html?id=${m.id}&type=tv` : `movie.html?id=${m.id}`;
    card.onclick = () => (window.location.href = url);
    grid.appendChild(card);
  });
}

function buildGenreChips() {
  const container = document.getElementById("genreDropdown");
  container.innerHTML = "";

  const allBtn = document.createElement("button");
  allBtn.className = "dropdown-item active";
  allBtn.textContent = "All Categories";
  allBtn.dataset.genre = "all";
  allBtn.onclick = () => selectGenre("all", "All Categories");
  container.appendChild(allBtn);

  GENRES.forEach((g) => {
    const btn = document.createElement("button");
    btn.className = "dropdown-item";
    btn.textContent = g;
    btn.dataset.genre = g.toLowerCase();
    btn.onclick = () => selectGenre(g.toLowerCase(), g);
    container.appendChild(btn);
  });
}

function toggleDropdown(id) {
  const content = document.getElementById(id);
  const isOpen = content.classList.contains("open");
  document
    .querySelectorAll(".dropdown-content")
    .forEach((c) => c.classList.remove("open"));
  if (!isOpen) content.classList.add("open");
}

function selectGenre(val, label) {
  currentGenre = val;
  document.getElementById("activeGenreLabel").textContent = label;
  document.querySelectorAll("#genreDropdown .dropdown-item").forEach((i) => {
    i.classList.toggle("active", i.dataset.genre === val);
  });
  document.getElementById("genreDropdown").classList.remove("open");
  loadResults();
}

function selectSort(val, label) {
  currentSort = val;
  document.getElementById("activeSortLabel").textContent = label;
  document.querySelectorAll("#sortDropdown .dropdown-item").forEach((i) => {
    i.classList.toggle("active", i.dataset.sort === val);
  });
  document.getElementById("sortDropdown").classList.remove("open");
  loadResults();
}

init();
