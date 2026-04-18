// ===== CONFIG & STATE =====
const API =
  window.location.protocol === "file:" || window.location.origin === "null"
    ? "http://localhost:3000"
    : window.location.origin;

let browsePage = 1;
let isBrowseLoading = false;
let selectedGenre = "All";
let sortBy = "download_count"; // defaulted to Most Popular

// Dynamically compute items per page = 15 rows × number of grid columns
function getPageSize() {
    const grid = document.getElementById("movieGrid");
    if (!grid) return 60;
    const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
    return cols * 15;
}

let movieBuffer = []; // buffer of pre-fetched movies
let movieApiPage = 1; // current YTS API page
const genres = ["All", "Action", "Adventure", "Animation", "Biography", "Comedy", "Crime", "Documentary", "Drama", "Family", "Fantasy", "History", "Horror", "Music", "Mystery", "Romance", "Sci-Fi", "Sport", "Thriller", "War", "Western"];

// Persistence & Helper logic
function toggleSidebar() {
  const sidebar = document.querySelector(".sidebar");
  const main = document.querySelector(".main");
  const overlay = document.querySelector(".sidebar-overlay");
  if (window.innerWidth <= 768) {
    const isOpen = sidebar.classList.toggle("mobile-open");
    if (overlay) overlay.classList.toggle("active", isOpen);
    document.body.style.overflow = isOpen ? "hidden" : "";
  } else {
    const isCollapsed = sidebar.classList.toggle("collapsed");
    localStorage.setItem("sidebarCollapsed", isCollapsed);
    if (main) {
      main.style.marginLeft = isCollapsed ? "84px" : "260px";
    }
  }
}

window.toggleDropdown = (id) => {
    const contents = document.querySelectorAll(".dropdown-content");
    contents.forEach(c => {
        if (c.id !== id) c.classList.remove("open");
    });
    document.getElementById(id).classList.toggle("open");
};

// Close dropdowns on outside click
window.onclick = (e) => {
    if (!e.target.closest(".dropdown-wrap")) {
        document.querySelectorAll(".dropdown-content").forEach(c => c.classList.remove("open"));
    }
};

function toggleTheme() {
    const html = document.documentElement;
    const isDark = html.getAttribute("data-theme") === "dark";
    const newTheme = isDark ? "light" : "dark";
    html.setAttribute("data-theme", newTheme);
    localStorage.setItem("theme", newTheme);

    const label = document.getElementById("theme-label");
    if (label) label.textContent = isDark ? "Light Mode" : "Dark Mode";
}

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

    // Render Genres in dropdown
    renderGenreChips();

    // Initial Load
    loadMovies(true);

    // Load More button (wired in JS, not HTML onclick)
    const loadMoreBtn = document.getElementById("loadMoreBtn");
    if (loadMoreBtn) {
        loadMoreBtn.onclick = () => loadMovies(false);
    }
});

function renderGenreChips() {
    const container = document.getElementById("genreChips");
    if (!container) return;
    container.innerHTML = genres.map(g => `
        <button class="dropdown-item ${selectedGenre === g ? 'active' : ''}" onclick="selectGenre('${g}')">${g}</button>
    `).join("");
}

window.selectGenre = (genre) => {
    selectedGenre = genre;
    document.getElementById("activeGenreLabel").textContent = genre === "All" ? "All Categories" : genre;
    document.getElementById("genreDropdown").classList.remove("open");
    renderGenreChips();
    movieBuffer = [];
    movieApiPage = 1;
    loadMovies(true);
};

window.selectSort = (s, label) => {
    sortBy = s;
    document.getElementById("activeSortLabel").textContent = label;
    document.getElementById("sortDropdown").classList.remove("open");

    // Update active state in sort dropdown
    const items = document.querySelectorAll("#sortDropdown .dropdown-item");
    items.forEach(item => {
        item.classList.toggle("active", item.getAttribute("data-sort") === s);
    });

    movieBuffer = [];
    movieApiPage = 1;
    loadMovies(true);
};

async function loadMovies(reset = false) {
    if (isBrowseLoading) return;
    isBrowseLoading = true;

    const grid = document.getElementById("movieGrid");
    const loadMoreBtn = document.getElementById("loadMoreBtn");
    const pageSize = getPageSize();
    const MAX_API_ITEMS = 50; // YTS API hard cap per request
    const excludedGenres = ["documentary", "reality", "news", "sport", "talk-show", "game-show", "musical", "music"];

    if (reset) {
        browsePage = 1;
        movieApiPage = 1;
        movieBuffer = [];
        grid.innerHTML = Array(pageSize).fill(`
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
        if (loadMoreBtn) loadMoreBtn.style.display = "none";
    }

    try {
        const genreParam = selectedGenre.toLowerCase() === "all" ? "all" : selectedGenre.toLowerCase();

        // Fill buffer until we have enough for one full page of rows
        while (movieBuffer.length < pageSize && movieApiPage <= 50) {
            const endpoint = `browse?genre=${encodeURIComponent(genreParam)}&sort_by=${sortBy}&page=${movieApiPage}&limit=${MAX_API_ITEMS}&t=${Date.now()}`;
            const data = await safeFetch(endpoint);
            movieApiPage++;

            const fetched = (data?.movies || [])
                .filter(m => !m.genres || !m.genres.some(g => excludedGenres.includes(g.toLowerCase())));

            if (fetched.length === 0) break; // no more results
            movieBuffer.push(...fetched);
        }

        // Move Superbad to the very end of the buffer if present
        const superbadIdx = movieBuffer.findIndex(m => m.title && m.title.toLowerCase() === "superbad");
        if (superbadIdx !== -1) {
            const superbad = movieBuffer.splice(superbadIdx, 1)[0];
            movieBuffer.push(superbad);
        }

        // Take exactly pageSize items from the front of the buffer
        const page = movieBuffer.splice(0, pageSize);

        if (page.length > 0) {
            if (reset) grid.innerHTML = "";
            renderMovieGrid(page);
            browsePage++;

            if (loadMoreBtn) {
                loadMoreBtn.style.display = movieBuffer.length > 0 || movieApiPage <= 50 ? "block" : "none";
            }
        } else if (reset) {
            grid.innerHTML = `<div class="empty-state">No movies found in this category.</div>`;
            if (loadMoreBtn) loadMoreBtn.style.display = "none";
        } else {
            if (loadMoreBtn) loadMoreBtn.style.display = "none";
        }
    } catch (e) {
        console.error("Movie Load Error:", e);
        if (reset) grid.innerHTML = `<div class="empty-state">Unable to load movies. Please check your connection.</div>`;
    } finally {
        isBrowseLoading = false;
        if (loadMoreBtn) loadMoreBtn.textContent = "Load More";
    }
}

function renderMovieGrid(movies) {
    const grid = document.getElementById("movieGrid");

    movies.forEach(movie => {
        const card = document.createElement("div");
        card.className = "movie-card";
        card.onclick = () => window.location.href = `movie.html?id=${movie.id}`;

        const rating = movie.rating || "N/A";
        const year = movie.year || "N/A";
        const image = movie.image || 'https://via.placeholder.com/210x295?text=No+Image';

        card.innerHTML = `
            <div class="poster-wrap">
                <img src="${image}" alt="${movie.title}" title="${movie.title}" loading="lazy" onerror="this.src='https://placehold.co/300x450/1e1f23/888?text=No+Poster'">
                <div class="card-play-overlay">
                    <div class="play-circle">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>
                    </div>
                </div>
                <div class="card-badges">
                    <div class="card-badge rating">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 2l3.09 6.26 6.91 1L17 14.14l1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1L12 2z"/>
                        </svg>
                        ${rating}
                    </div>
                </div>
            </div>
            <div class="card-info">
                <div class="card-title">${movie.title}</div>
                <div class="card-meta">
                    <span>${year} • Movie</span>
                    ${rating !== 'N/A' ? `<span class="meta-rating">IMDb ${rating}</span>` : ''}
                </div>
            </div>
        `;
        grid.appendChild(card);
    });
}

// ===== SEARCH HANDLERS =====
function doSearch() {
    const q = document.getElementById("searchInput").value.trim();
    if (q) window.location.href = `search.html?q=${encodeURIComponent(q)}`;
}

// ===== OPTIMIZED SEARCH SUGGESTIONS =====
const searchCache = {};
let searchDebounce = null;
let searchController = null;

async function handleSearchInput() {
    clearTimeout(searchDebounce);
    const q = document.getElementById("searchInput").value.trim();
    const suggestionsEl = document.getElementById("searchSuggestions");

    if (q.length < 2) {
        if (suggestionsEl) suggestionsEl.style.display = "none";
        return;
    }

    if (searchCache[q]) {
        renderSuggestions(searchCache[q]);
        return;
    }

    searchDebounce = setTimeout(async () => {
        if (searchController) searchController.abort();
        searchController = new AbortController();

        try {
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
                rating: res.show.rating?.average || 0,
                type: "tv"
            }));

            const combined = [...(movies || []).slice(0, 3).map(m => ({ ...m, type: 'movie' })), ...tvshows];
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
    window.location.href = type === 'tv' ? `series.html?id=${id}` : `movie.html?id=${id}`;
};

// Close suggestions on outside click
document.addEventListener("click", (e) => {
    const suggestionsEl = document.getElementById("searchSuggestions");
    if (suggestionsEl && !e.target.closest(".search-bar-wrap")) {
        suggestionsEl.style.display = "none";
    }
});

