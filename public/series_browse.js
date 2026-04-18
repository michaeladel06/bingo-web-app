const API = window.location.protocol === "file:" || window.location.origin === "null"
    ? "http://localhost:3000"
    : window.location.origin;

const TVMAZE_API = "https://api.tvmaze.com";
let seriesPage = 0;
let isSeriesLoading = false;
let selectedGenre = "All";
let sortBy = "rating"; // defaulted to Top Rated

// Dynamically compute items per page = 15 rows × number of grid columns
function getPageSize() {
    const grid = document.getElementById("movieGrid");
    if (!grid) return 60;
    const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
    return cols * 15;
}

let seriesBuffer = []; // holds pre-fetched/filtered shows
let seriesBufferPage = 0; // which TVMaze page we've fetched up to
const genres = ["All", "Action", "Adventure", "Anime", "Comedy", "Crime", "Documentary", "Drama", "Family", "Fantasy", "Horror", "Medical", "Music", "Mystery", "Romance", "Sci-Fi", "Sports", "Supernatural", "Thriller", "War", "Western"];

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

    const track = document.getElementById("theme-track");
    if (track) track.classList.toggle("active", newTheme === "light");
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

    // Initial Sidebar Links Correction
    const mType = new URLSearchParams(window.location.search).get('type') || 'tv';
    if (document.getElementById('nav-movies')) document.getElementById('nav-movies').classList.remove('active');
    if (document.getElementById('nav-series')) document.getElementById('nav-series').classList.add('active');

    // Re-enable transitions after initial state is applied
    setTimeout(() => {
        document.body.classList.remove("preload");
    }, 100);

    // Render Genres in dropdown
    renderGenreChips();

    // Initial Load
    loadSeries(true);

    // Load More button
    const loadMoreBtn = document.getElementById("loadMoreBtn");
    if (loadMoreBtn) {
        loadMoreBtn.onclick = () => loadSeries(false);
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
    loadSeries(true);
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

    loadSeries(true);
};

async function loadSeries(reset = false) {
    if (isSeriesLoading) return;
    isSeriesLoading = true;

    const grid = document.getElementById("movieGrid");
    const loadMoreBtn = document.getElementById("loadMoreBtn");

    if (reset) {
        seriesPage = 0;
        seriesBufferPage = 0;
        seriesBuffer = [];
        const pageSize = getPageSize();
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
        // Fill buffer until we have at least getPageSize() items
        while (seriesBuffer.length < getPageSize() && seriesBufferPage < 25) {
            let pageData = null;
            const cacheKey = `tvmaze_page_${seriesBufferPage}`;
            const cached = sessionStorage.getItem(cacheKey);
            
            if (cached) {
                pageData = JSON.parse(cached);
            } else {
                const res = await fetch(`${TVMAZE_API}/shows?page=${seriesBufferPage}`);
                if (res.ok) {
                    pageData = await res.json();
                    sessionStorage.setItem(cacheKey, JSON.stringify(pageData));
                }
            }

            if (pageData) {
                const filtered = pageData.filter(s => {
                    if (selectedGenre === "All") return true;
                    return s.genres && s.genres.includes(selectedGenre);
                });
                seriesBuffer = [...seriesBuffer, ...filtered];
            }
            seriesBufferPage++;
        }

        // Sort the entire buffer
        if (sortBy === "rating") {
            seriesBuffer.sort((a, b) => (b.rating?.average || 0) - (a.rating?.average || 0));
        } else if (sortBy === "year") {
            seriesBuffer.sort((a, b) => {
                const yA = a.premiered ? parseInt(a.premiered.split("-")[0]) : 0;
                const yB = b.premiered ? parseInt(b.premiered.split("-")[0]) : 0;
                return yB - yA;
            });
        }

        // Take the next getPageSize() items from the buffer
        const page = seriesBuffer.splice(0, getPageSize());

        if (page.length > 0) {
            if (reset) grid.innerHTML = "";
            renderSeriesGrid(page);
            seriesPage++;

            if (loadMoreBtn) {
                loadMoreBtn.style.display = "block";
            }
        } else if (reset) {
            grid.innerHTML = `<div class="empty-state">No series found in this category.</div>`;
            if (loadMoreBtn) loadMoreBtn.style.display = "none";
        } else {
            if (loadMoreBtn) loadMoreBtn.style.display = "none";
        }
    } catch (e) {
        console.error("Series Load Error:", e);
    } finally {
        isSeriesLoading = false;
        if (loadMoreBtn) loadMoreBtn.textContent = "Load More";
    }
}

function renderSeriesGrid(shows) {
    const grid = document.getElementById("movieGrid");

    shows.forEach(show => {
        const card = document.createElement("div");
        card.className = "movie-card";
        card.onclick = () => window.location.href = `series.html?id=${show.id}`;

        const rating = show.rating.average || "N/A";
        const year = show.premiered ? show.premiered.split("-")[0] : "N/A";
        const image = show.image ? show.image.medium : 'https://via.placeholder.com/210x295?text=No+Image';
        const network = show.network ? show.network.name : (show.webChannel ? show.webChannel.name : "N/A");
        const status = show.status === "Running" ? "Ongoing" : "Ended";
        const language = show.language || "English";

        card.innerHTML = `
            <div class="poster-wrap">
                <img src="${image}" alt="${show.name}" title="${show.name}" loading="lazy" onerror="this.src='https://placehold.co/300x450/1e1f23/888?text=No+Poster'">
                <div class="card-play-overlay">
                    <div class="play-circle">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>
                    </div>
                </div>
            </div>
            <div class="card-info">
                <div class="card-title">${show.name}</div>
                <div class="card-meta" style="flex-wrap: wrap; gap: 4px;">
                    <div style="width: 100%; display: flex; justify-content: space-between; margin-bottom: 4px;">
                        <span style="color: var(--primary); font-weight: 700; font-size: 0.75rem;">${network}</span>
                        <span style="font-size: 0.75rem;">${year}</span>
                    </div>
                    <div style="width: 100%; display: flex; justify-content: space-between; align-items: center;">
                        <span style="font-size: 0.75rem; color: var(--text-dim);">${status} • ${language}</span>
                        <span class="meta-rating">IMDb ${rating}</span>
                    </div>
                </div>
            </div>
        `;
        grid.appendChild(card);
    });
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

