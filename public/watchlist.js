const API = window.location.protocol === "file:" || window.location.origin === "null"
    ? "http://localhost:3000"
    : window.location.origin;

const searchCache = {};
let searchDebounce = null;
let searchController = null;

document.addEventListener("DOMContentLoaded", async () => {
    // Check if user is logged in
    const { data: { user } } = await window.supabase.auth.getUser();
    if (!user) {
        window.location.href = 'signin.html';
        return;
    }

    if (localStorage.getItem('sidebarCollapsed') === 'true') {
        document.querySelector(".sidebar").classList.add("collapsed");
        const main = document.querySelector(".main");
        if (main) main.style.marginLeft = "84px";
    }

    const savedTheme = localStorage.getItem("theme") || "dark";
    document.documentElement.setAttribute("data-theme", savedTheme);
    const themeLabel = document.getElementById("theme-label");
    if (themeLabel) themeLabel.textContent = savedTheme === "dark" ? "Dark Mode" : "Light Mode";

    renderWatchlist();

    setTimeout(() => {
        document.documentElement.classList.remove("init-collapsed");
        document.body.classList.remove("preload");
    }, 100);
});

// ===== SIDEBAR =====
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

// ===== THEME =====
function toggleTheme() {
    const html = document.documentElement;
    const isDark = html.getAttribute("data-theme") === "dark";
    const newTheme = isDark ? "light" : "dark";
    html.setAttribute("data-theme", newTheme);
    localStorage.setItem("theme", newTheme);
    const label = document.getElementById("theme-label");
    if (label) label.textContent = newTheme === "dark" ? "Dark Mode" : "Light Mode";
}

function makeCard(m) {
    const url = m.type === 'tv' ? `series.html?id=${m.content_id}` : `movie.html?id=${m.content_id}`;

    return `
        <div class="movie-card" style="position:relative;">
            <div class="poster-wrap" onclick="window.location.href='${url}'">
                <img src="${m.image}" alt="${m.title}" loading="lazy" onerror="this.src='https://placehold.co/300x450/1e1f23/888?text=No+Poster'">
                <div class="card-play-overlay">
                    <div class="play-circle"><svg width="24" height="24" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg></div>
                </div>
            </div>
            <div class="card-info">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
                    <div class="card-title" onclick="window.location.href='${url}'" style="cursor:pointer;flex:1;">${m.title}</div>
                    <button onclick="removeFromWatchlist('${m.content_id}', '${m.type}')" style="background:none;border:none;color:var(--text-dim);font-size:0.7rem;cursor:pointer;padding:0;font-weight:600;" onmouseover="this.style.color='var(--red)'" onmouseout="this.style.color='var(--text-dim)'">REMOVE</button>
                </div>
                <div class="card-meta">
                    <span>${m.year || ''}</span>
                    ${m.rating ? `<span class="meta-rating">IMDb ${m.rating}</span>` : ''}
                </div>
                ${m.note ? `
                <div style="
                    margin-top:12px;
                    background:rgba(255,255,255,0.03);
                    border:1px solid rgba(255,255,255,0.05);
                    border-radius:10px;
                    padding:10px;
                    position:relative;
                ">
                    <div style="font-size:0.6rem;font-weight:800;color:var(--red);text-transform:uppercase;letter-spacing:0.8px;margin-bottom:4px;display:flex;align-items:center;gap:4px;">
                        <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                        Personal Note
                    </div>
                    <div style="
                        font-size:0.75rem;
                        color:var(--text-dim);
                        line-height:1.4;
                        font-style:italic;
                        font-family:'Inter', sans-serif;
                    ">"${m.note}"</div>
                </div>` : ''}
            </div>
        </div>`;
}

// ===== WATCHLIST RENDER =====
async function renderWatchlist() {
    const { data: list, error } = await window.supabase
        .from('watchlist')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        console.error("Error fetching watchlist:", error.message);
        return;
    }

    const movies = list.filter(m => m.type === 'movie');
    const series = list.filter(m => m.type === 'tv');

    const moviesSection = document.getElementById("moviesSection");
    const seriesSection = document.getElementById("seriesSection");
    const emptyEl = document.getElementById("watchlistEmpty");
    const statsEl = document.getElementById("watchlistStats");

    if (list.length === 0) {
        moviesSection.style.display = "none";
        seriesSection.style.display = "none";
        emptyEl.style.display = "block";
        if (statsEl) statsEl.innerHTML = "";
        emptyEl.innerHTML = `
            <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;
                padding:120px 20px;text-align:center;background:rgba(255,255,255,0.02);
                border-radius:40px;border:1px dashed rgba(255,255,255,0.1);backdrop-filter:blur(10px);">
                <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="var(--red)" stroke-width="1.5" style="margin-bottom:24px;opacity:.2;">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
                </svg>
                <p style="font-size:1.25rem;font-weight:500;color:var(--text-dim);margin-bottom:16px;font-family:'Outfit',sans-serif;">Your watchlist is empty.</p>
                <a href="index.html" style="color:var(--red);text-decoration:none;font-weight:700;">BROWSE CONTENT</a>
            </div>`;
        return;
    }

    emptyEl.style.display = "none";

    // Stats bar
    if (statsEl) {
        const watchedMins = parseInt(localStorage.getItem("totalWatchedMinutes") || "0");
        const h = Math.floor(watchedMins / 60);
        const m = watchedMins % 60;
        const watchStr = h > 0 ? `${h}h${m > 0 ? ' '+m+'m' : ''}` : `${m}m`;

        const statPill = (label, count, color) => `
            <div style="display:flex;align-items:center;gap:6px;background:rgba(255,255,255,0.03);
                border:1px solid rgba(255,255,255,0.06);border-radius:8px;padding:6px 12px;">
                <span style="font-size:0.72rem;color:var(--text-dim);font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">${label}</span>
                <span style="font-size:0.85rem;font-weight:800;color:${color};font-family:'Outfit',sans-serif;">${count}</span>
            </div>`;
        statsEl.innerHTML =
            statPill("Movies", movies.length, "#ff6b35") +
            statPill("Series", series.length, "#3ecfcf") +
            statPill("Watched", watchStr, "var(--red)") +
            statPill("Total", list.length, "#fff");
    }

    // Movies section
    if (movies.length > 0) {
        moviesSection.style.display = "block";
        document.getElementById("movieCount").textContent = `${movies.length} movie${movies.length > 1 ? 's' : ''} saved`;
        document.getElementById("moviesGrid").innerHTML = movies.map(makeCard).join("");
    } else {
        moviesSection.style.display = "none";
    }

    // Series section
    if (series.length > 0) {
        seriesSection.style.display = "block";
        document.getElementById("seriesCount").textContent = `${series.length} serie${series.length > 1 ? 's' : ''} saved`;
        document.getElementById("seriesGrid").innerHTML = series.map(makeCard).join("");
    } else {
        seriesSection.style.display = "none";
    }
}

async function removeFromWatchlist(contentId, type) {
    const { error } = await window.supabase
        .from('watchlist')
        .delete()
        .match({ content_id: contentId, type: type });

    if (error) {
        console.error("Error removing from watchlist:", error.message);
        return;
    }
    renderWatchlist();
}

async function clearWatchlist() {
    if (confirm("Clear your entire watchlist?")) {
        const { data: { user } } = await window.supabase.auth.getUser();
        if (!user) return;

        const { error } = await window.supabase
            .from('watchlist')
            .delete()
            .match({ user_id: user.id });

        if (error) {
            console.error("Error clearing watchlist:", error.message);
            return;
        }
        renderWatchlist();
    }
}

// ===== SEARCH =====
async function handleSearchInput() {
    clearTimeout(searchDebounce);
    const q = document.getElementById("searchInput").value.trim();
    const suggestionsEl = document.getElementById("searchSuggestions");
    if (q.length < 2) { if (suggestionsEl) suggestionsEl.style.display = "none"; return; }
    if (searchCache[q]) { renderSuggestions(searchCache[q]); return; }

    searchDebounce = setTimeout(async () => {
        if (searchController) searchController.abort();
        searchController = new AbortController();
        try {
            const [movies, tvResults] = await Promise.all([
                fetch(`${API}/suggestions?q=${encodeURIComponent(q)}`, { signal: searchController.signal }).then(r => r.ok ? r.json() : []),
                fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`, { signal: searchController.signal }).then(r => r.ok ? r.json() : [])
            ]);
            const tvshows = tvResults.slice(0, 3).map(res => ({
                id: res.show.id, title: res.show.name,
                year: res.show.premiered ? res.show.premiered.split("-")[0] : "N/A",
                rating: res.show.rating?.average || 0, type: "tv"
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
    if (!q) { el.style.display = "none"; return; }
    const directSearchHtml = `
        <div class="search-suggestion" onclick="window.location.href='search.html?q=${encodeURIComponent(q)}'">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color:var(--text-dim);flex-shrink:0;">
                <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
            </svg>
            <div class="suggestion-info"><div class="suggestion-title">Search for "${q}"</div></div>
        </div>`;
    if (!list || list.length === 0) { el.innerHTML = directSearchHtml; el.style.display = "block"; return; }
    const listHtml = list.sort((a, b) => (b.rating || 0) - (a.rating || 0)).map(m => {
        const url = m.type === "tv" ? `series.html?id=${m.id}` : `movie.html?id=${m.id}`;
        return `<div class="search-suggestion" onclick="window.location.href='${url}'">
            <div class="suggestion-info">
                <div class="suggestion-title">${m.title}</div>
                <span class="suggestion-meta">${m.year}${m.type === 'tv' ? ' • Series' : ' • Movie'}${m.rating ? ' • IMDb ' + m.rating : ''}</span>
            </div>
        </div>`;
    }).join("");
    el.innerHTML = directSearchHtml + listHtml;
    el.style.display = "block";
}

function doSearch() {
    const q = document.getElementById("searchInput").value.trim();
    if (q) window.location.href = `search.html?q=${encodeURIComponent(q)}`;
}

function expandFollowing() {
    const list = document.getElementById('followingList');
    if (list) { list.classList.add('expanded'); list.style.maxHeight = '100%'; }
    const btn = document.querySelector('.load-more-item');
    if (btn) btn.style.display = 'none';
}

document.addEventListener("click", (e) => {
    const suggestionsEl = document.getElementById("searchSuggestions");
    if (suggestionsEl && !e.target.closest(".search-bar-wrap")) suggestionsEl.style.display = "none";
});

