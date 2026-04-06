// ====== UI & NAVIGATION LOGIC ====== //
const API = window.location.protocol === "file:" || window.location.origin === "null"
    ? "http://localhost:3000"
    : window.location.origin;

window.toggleSidebar = () => {
    const sidebar = document.querySelector(".sidebar");
    const isCollapsed = sidebar.classList.toggle("collapsed");
    localStorage.setItem("sidebarCollapsed", isCollapsed);
};

window.toggleTheme = () => {
    const html = document.documentElement;
    const isDark = html.getAttribute("data-theme") === "dark";
    const newTheme = isDark ? "light" : "dark";
    html.setAttribute("data-theme", newTheme);
    localStorage.setItem("theme", newTheme);

    const label = document.getElementById("theme-label");
    if (label) label.textContent = isDark ? "Light Mode" : "Dark Mode";
};

// ====== MOVIE DETAILS — movie.js ====== //
let currentMovie = null;
let isSynopsisExpanded = false;

// ── UI Helpers ──

const urlParams = new URLSearchParams(window.location.search);
const movieId = urlParams.get("id");
const movieType = urlParams.get("type") || "movie";


window.toggleReadMore = () => {
    isSynopsisExpanded = !isSynopsisExpanded;
    const summaryEl = document.getElementById("det-summary");
    const btn = document.getElementById("read-more-btn");
    if (summaryEl && btn) {
        summaryEl.classList.toggle("truncated", !isSynopsisExpanded);
        btn.classList.toggle("expanded", isSynopsisExpanded);
        btn.querySelector("span").textContent = isSynopsisExpanded ? "Read Less" : "Read More";
    }
};

async function init() {
    // Redirect TV/Series requests to the correct page
    if (movieType === "tv" || movieType === "series") {
        window.location.href = `series.html${window.location.search}`;
        return;
    }

    const detailsView = document.getElementById("movieDetailsView");
    const navMovies = document.getElementById("nav-movies");
    const navSeries = document.getElementById("nav-series");

    if (navMovies) navMovies.classList.add("active");
    if (navSeries) navSeries.classList.remove("active");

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

    // Re-enable transitions
    setTimeout(() => {
        document.body.classList.remove("preload");
    }, 100);

    if (!movieId) return;

    const m = await safeFetch(`details?id=${movieId}`);
    if (!m) return;
    currentMovie = m;

    document.title = `${m.title} | Bingo`;

    // UI Mapping
    const titleEl = document.getElementById("det-title");
    titleEl.textContent = m.title;
    titleEl.classList.remove("skeleton", "skeleton-text");
    titleEl.style.height = "auto";

    const ratingEl = document.getElementById("det-rating");
    ratingEl.textContent = m.rating || "N/A";
    ratingEl.classList.remove("skeleton", "skeleton-text");

    const yearEl = document.getElementById("det-year");
    if (yearEl) {
        yearEl.textContent = m.year || "N/A";
        yearEl.classList.remove("skeleton", "skeleton-text");
    }

    const runtimeEl = document.getElementById("det-runtime");
    if (runtimeEl) {
        let runtimeStr = m.runtime ? `${m.runtime} min` : "N/A";
        if (m.runtime) {
            const hrs = Math.floor(m.runtime / 60);
            const mins = m.runtime % 60;
            runtimeStr += ` (${hrs}h ${mins}m)`;
        }
        runtimeEl.textContent = runtimeStr;
        runtimeEl.classList.remove("skeleton", "skeleton-text");
    }

    const summaryEl = document.getElementById("det-summary");
    summaryEl.textContent = m.summary || "No overview available.";
    summaryEl.classList.remove("skeleton", "skeleton-text", "truncated");

    const posterImg = document.getElementById("det-poster");
    posterImg.onload = () => {
        posterImg.style.opacity = "1";
        document.getElementById("det-poster-container").classList.remove("skeleton");
    };
    posterImg.src = m.image;

    const backdropImg = document.getElementById("det-backdrop");
    backdropImg.onload = () => {
        backdropImg.style.opacity = "1";
        document.getElementById("det-header-container").classList.remove("skeleton");
    };
    backdropImg.src = m.background || m.image;

    document.getElementById("det-genres").innerHTML = (m.genres || [])
        .map((g) => `<span class="genre-pill">${g}</span>`)
        .join("");

    if (m.director) {
        const dirEl = document.getElementById("det-director-name");
        const dirImg = document.getElementById("det-director-img");
        if (dirEl) dirEl.textContent = m.director.name || "—";
        if (dirImg) {
            dirImg.src = m.director.image || "";
            dirImg.style.display = "block";
        }
    }

    const castRow = document.getElementById("det-cast-row");
    if (castRow && m.cast) {
        castRow.innerHTML = m.cast
            .map((c) => `<div class="crew-avatar-wrap" data-tip="${c.name.replace(/"/g, "&quot;")}">
                <img src="${c.image || ""}" alt="${c.name}" style="width:72px;height:72px;border-radius:50%;object-fit:cover;border:2px solid rgba(255,255,255,0.07);background:#1a1a1a;">
            </div>`)
            .join("");
    }

    // Render Similar
    const simSection = document.getElementById("similar-section");
    const simRow = document.getElementById("det-similar-row");
    if (simSection && simRow && m.similar && m.similar.length > 0) {
        simSection.style.display = "block";
        simRow.innerHTML = m.similar.slice(0, 8).map(s => renderSimCard(s)).join("");
    } else if (simSection) {
        simSection.style.display = "none";
    }

    document.getElementById("det-play-btn").onclick = () => openPlayer(m);

    const trailerBtn = document.getElementById("det-trailer-btn");
    if (m.yt_trailer_code) {
        trailerBtn.style.display = "flex";
        trailerBtn.onclick = () => openTrailer(m.yt_trailer_code);
    }

    const watchBtn = document.querySelector(".btn-watchlist");
    if (watchBtn) watchBtn.onclick = () => toggleWatchlist();
    updateWatchlistBtn();
}

function renderSimCard(s) {
    return `
        <div class="movie-card" onclick="window.location.href='movie.html?id=${s.id}'">
            <div class="poster-wrap">
                <img src="${s.image}" alt="${s.title}" loading="lazy">
                <div class="card-play-overlay">
                    <div class="play-circle"><svg width="24" height="24" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z" /></svg></div>
                </div>
            </div>
            <div class="card-info">
                <div class="card-title">${s.title}</div>
                <div class="card-meta"><span>${s.year}</span><span class="meta-rating">IMDb ${s.rating}</span></div>
            </div>
        </div>`;
}

let similarPage = 1;
window.loadMoreSimilar = () => {
    if (!currentMovie || !currentMovie.similar) return;
    const btn = document.getElementById("loadMoreSimBtn");
    const row = document.getElementById("det-similar-row");
    if (!btn || !row) return;

    similarPage++;
    const start = (similarPage - 1) * 4;
    const nextBatch = currentMovie.similar.slice(start, start + 4);
    
    if (nextBatch.length > 0) {
        row.innerHTML += nextBatch.map(s => renderSimCard(s)).join("");
    }
    
    if (start + 4 >= currentMovie.similar.length) {
        btn.style.display = "none";
    }
};

// Player Logic
let playerStarted = false;
let watchTimer = null;

function trackWatchTime() {
    if (watchTimer) clearInterval(watchTimer);
    watchTimer = setInterval(() => {
        let mins = parseInt(localStorage.getItem("totalWatchedMinutes") || "0");
        localStorage.setItem("totalWatchedMinutes", mins + 1);
    }, 60000); // Check every minute
}

function startPlayback() {
    if (playerStarted) return;
    playerStarted = true;
    const intro = document.getElementById("player-intro-layer");
    const iframe = document.getElementById("movie-iframe");
    const spin = document.getElementById("player-spinner");
    const playSvg = document.getElementById("player-play-svg");

    if (playSvg) {
        playSvg.style.opacity = "0";
        setTimeout(() => playSvg.style.display = "none", 400);
    }

    // Direct reveal
    if (intro) {
        intro.style.opacity = "0";
        setTimeout(() => intro.style.display = "none", 1200);
    }
    if (spin) {
        spin.style.opacity = "0";
        setTimeout(() => spin.style.display = "none", 1200);
    }
    if (iframe) iframe.style.opacity = "1";
    trackWatchTime();
}

async function openPlayer(movie) {
    const modal = document.getElementById("player-modal");
    const mainContent = document.getElementById("movieDetailsView");
    
    modal.style.display = "flex";
    document.body.style.overflow = "hidden";
    if (mainContent) mainContent.style.visibility = "hidden";

    const iframe = document.getElementById("movie-iframe");
    const backdrop = document.getElementById("player-backdrop");
    const intro = document.getElementById("player-intro-layer");
    const spinner = document.getElementById("player-spinner");
    const playSvg = document.getElementById("player-play-svg");
    const interaction = document.getElementById("player-interaction-layer");

    playerStarted = false;
    if (backdrop) backdrop.src = movie.background || movie.image;
    if (intro) { 
        intro.style.display = "block"; 
        intro.style.opacity = "1"; 
        intro.style.visibility = "visible";
    }
    if (spinner) { 
        spinner.style.display = "block"; 
        spinner.style.opacity = "1"; 
    }
    if (playSvg) {
        playSvg.style.display = "none";
        playSvg.style.opacity = "0";
    }

    if (interaction) {
        interaction.style.pointerEvents = "none";
        interaction.style.opacity = "1";
    }

    iframe.style.opacity = "0";
    iframe.src = `https://vidsrc.xyz/embed/movie/${movie.imdb_code || movie.id}`;
    
    iframe.onload = () => {
        if (spinner) {
            spinner.style.opacity = "0";
            setTimeout(() => spinner.style.display = "none", 400);
        }
        if (playSvg) { 
            playSvg.style.display = "block"; 
            setTimeout(() => { playSvg.style.opacity = "1"; }, 50);
        }
        
        if (interaction) interaction.style.pointerEvents = "auto";
        iframe.style.opacity = "0.001";
        iframe.style.pointerEvents = "auto";

        const trigger = () => {
            // Only start playback if the page is still visible (not hidden by a new tab/popup)
            if (document.activeElement === iframe && !playerStarted && document.visibilityState === 'visible') {
                startPlayback();
                window.removeEventListener("blur", trigger);
            } else if (document.visibilityState === 'hidden') {
                // A new tab/ad popped — do NOT start playback, refocus instead
                window.removeEventListener("blur", trigger);
                setTimeout(() => window.focus(), 100);
            }
        };
        window.addEventListener("blur", trigger);
    };
}

window.closePlayer = () => {
    if (watchTimer) clearInterval(watchTimer);
    watchTimer = null;
    const modal = document.getElementById("player-modal");
    const mainContent = document.getElementById("movieDetailsView");
    modal.style.display = "none";
    document.body.style.overflow = "auto";
    if (mainContent) mainContent.style.visibility = "visible";
    document.getElementById("movie-iframe").src = "";
};
async function openTrailer(code) {
    const modal = document.getElementById("player-modal");
    const iframe = document.getElementById("movie-iframe");
    const intro = document.getElementById("player-intro-layer");
    
    modal.style.display = "flex";
    document.body.style.overflow = "hidden";
    
    if (intro) intro.style.display = "none";
    if (iframe) {
        iframe.src = `https://www.youtube.com/embed/${code}?autoplay=1&rel=0`;
        iframe.style.opacity = "1";
        iframe.style.pointerEvents = "auto";
    }
}

window.scrollCast = (amount) => {
    document.getElementById("det-cast-row").scrollBy({ left: amount, behavior: "smooth" });
};

// --- Global Tooltip ---
const _ftip = document.createElement("div");
_ftip.id = "crew-ftip";
Object.assign(_ftip.style, {
    position: "fixed", zIndex: "999999", pointerEvents: "none", background: "rgba(10,10,13,0.92)",
    border: "1px solid rgba(255,255,255,0.15)", color: "#fff", fontSize: "0.75rem", padding: "5px 11px",
    borderRadius: "7px", opacity: "0", transition: "opacity 0.15s ease", transform: "translateX(-50%)"
});
document.body.appendChild(_ftip);

document.addEventListener("mouseover", (e) => {
    const wrap = e.target.closest("[data-tip]");
    if (!wrap) return;
    _ftip.textContent = wrap.dataset.tip;
    _ftip.style.opacity = "1";
    const r = wrap.getBoundingClientRect();
    _ftip.style.top = r.top - 40 + "px";
    _ftip.style.left = r.left + r.width / 2 + "px";
});
document.addEventListener("mouseout", (e) => { if (e.target.closest("[data-tip]")) _ftip.style.opacity = "0"; });

// --- SEARCH ---
window.handleSearchInput = async () => {
    const q = document.getElementById("searchInput").value.trim();
    const suggestionsEl = document.getElementById("searchSuggestions");
    if (q.length < 2) { suggestionsEl.style.display = "none"; return; }

    const [movies, series] = await Promise.all([
        fetch(`${API}/suggestions?q=${encodeURIComponent(q)}`).then(r => r.json()),
        fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`).then(r => r.json())
    ]);

    const combined = [
        ...(movies || []).slice(0, 3).map(m => ({ ...m, type: 'movie' })),
        ...(series || []).slice(0, 3).map(s => ({
            id: s.show.id, title: s.show.name, year: s.show.premiered ? s.show.premiered.split('-')[0] : '', image: s.show.image ? s.show.image.medium : '', type: 'series'
        }))
    ];

    const searchDirectHtml = `
      <div class="search-suggestion" onclick="window.location.href='search.html?q=${encodeURIComponent(q)}'">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-dim); flex-shrink: 0;">
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
          </svg>
          <div class="suggestion-info">
              <div class="suggestion-title">Search for "${q}"</div>
          </div>
      </div>
    `;

    const listHtml = combined
        .sort((a, b) => (b.rating || 0) - (a.rating || 0))
        .map(m => `
        <div class="search-suggestion" onclick="viewSuggestion('${m.id}', '${m.type}')">
            <div class="suggestion-info">
                <div class="suggestion-title">${m.title}</div>
                <span class="suggestion-meta">${m.year} ${m.type === 'series' ? '• Series' : ''}${m.rating ? ' • IMDb ' + m.rating : ''}</span>
            </div>
        </div>`).join("");

    suggestionsEl.innerHTML = searchDirectHtml + listHtml;
    suggestionsEl.style.display = "block";
};

window.viewSuggestion = (id, type) => {
    window.location.href = type === 'series' ? `series.html?id=${id}` : `movie.html?id=${id}`;
};

// --- WATCHLIST ---
window.toggleWatchlist = () => {
    if (!currentMovie) return;
    let list = JSON.parse(localStorage.getItem("watchlist") || "[]");
    const idx = list.findIndex(i => i.id == currentMovie.id && i.type === 'movie');
    if (idx > -1) {
        // Already saved — remove immediately
        list.splice(idx, 1);
        localStorage.setItem("watchlist", JSON.stringify(list));
        updateWatchlistBtn();
    } else {
        // Not saved yet — show comment modal
        openCommentModal({
            id: currentMovie.id,
            type: 'movie',
            title: currentMovie.title,
            image: currentMovie.image,
            year: currentMovie.year,
            rating: currentMovie.rating
        });
    }
};

// ===== COMMENT MODAL =====
let _pendingWatchlistItem = null;

function openCommentModal(item) {
    _pendingWatchlistItem = item;
    const modal = document.getElementById("commentModal");
    if (!modal) return;
    document.getElementById("cmTitle").textContent = item.title;
    document.getElementById("cmMeta").textContent = `${item.year || ''} • ${item.type === 'tv' ? 'Series' : 'Movie'}${item.rating ? ' • IMDb ' + item.rating : ''}`;
    document.getElementById("cmNote").value = '';
    modal.style.display = "flex";
    setTimeout(() => document.getElementById("cmNote").focus(), 100);
}

window.cancelCommentModal = () => {
    document.getElementById("commentModal").style.display = "none";
    _pendingWatchlistItem = null;
};

window.confirmCommentModal = () => {
    if (!_pendingWatchlistItem) return;
    const note = document.getElementById("cmNote").value.trim();
    const item = { ..._pendingWatchlistItem, note: note || '' };
    
    let list = JSON.parse(localStorage.getItem("watchlist") || "[]");
    
    // Safety check again before pushing
    const exists = list.some(i => i.id == item.id && i.type === item.type);
    if (!exists) {
        list.push(item);
        localStorage.setItem("watchlist", JSON.stringify(list));
    }
    
    document.getElementById("commentModal").style.display = "none";
    _pendingWatchlistItem = null;
    updateWatchlistBtn();
    animateToWatchlist();
};

function animateToWatchlist() {
    const poster = document.getElementById("det-poster");
    const target = document.getElementById("nav-watchlist");
    if (!poster || !target) return;

    const rect = poster.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();

    const clone = poster.cloneNode(true);
    clone.className = "fly-item";
    
    // Initial position matching the actual poster
    Object.assign(clone.style, {
        top: rect.top + "px",
        left: rect.left + "px",
        width: rect.width + "px",
        height: rect.height + "px",
        opacity: "1",
        transform: "none",
        transition: "all 0.6s cubic-bezier(0.4, 0, 0, 1)"
    });
    
    document.body.appendChild(clone);

    // Force reflow
    clone.offsetHeight;

    // Direct Fly to Sidebar (Faster)
    Object.assign(clone.style, {
        top: (targetRect.top + targetRect.height / 2 - 20) + "px",
        left: (targetRect.left + targetRect.width / 2 - 15) + "px",
        width: "30px",
        height: "45px",
        opacity: "0.2",
        transform: "rotate(25deg) scale(0.1)"
    });

    setTimeout(() => {
        clone.remove();
        target.classList.add("watchlist-ping");
        setTimeout(() => target.classList.remove("watchlist-ping"), 600);
    }, 600); // Match 0.6s
}

function updateWatchlistBtn() {
    const btn = document.querySelector(".btn-watchlist");
    if (!btn || !currentMovie) return;
    const list = JSON.parse(localStorage.getItem("watchlist") || "[]");
    const exists = list.some(i => i.id == currentMovie.id && i.type === 'movie');
    btn.classList.toggle("active", exists);
}

window.doSearch = () => {
    const q = document.getElementById("searchInput").value.trim();
    if (q) window.location.href = `search.html?q=${encodeURIComponent(q)}`;
};

window.onload = init;
