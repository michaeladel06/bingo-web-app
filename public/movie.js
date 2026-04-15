// ====== UI & NAVIGATION LOGIC ====== //
const API = window.location.protocol === "file:" || window.location.origin === "null"
    ? "http://localhost:3000"
    : window.location.origin;

window.toggleSidebar = () => {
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
let currentSourceIndex = 0;

const movieSources = [
    (id) => `https://vidlink.pro/movie/${id}`,
    (id) => `https://vidsrc.xyz/embed/movie/${id}`,
    (id) => `https://vidsrc.me/embed/movie/${id}`,
    (id) => `https://vidsrc.to/embed/movie/${id}`
];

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

    // Restore sidebar
    if (window.innerWidth > 768) {
        if (localStorage.getItem("sidebarCollapsed") === "true")
            document.querySelector(".sidebar").classList.add("collapsed");
    } else {
        // Mobile: Change sidebar toggle to back button
        const backBtn = document.querySelector(".arrow-btn");
        if (backBtn) {
            backBtn.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>';
            backBtn.onclick = (e) => {
                e.stopPropagation();
                window.location.href = 'index.html';
            };
            backBtn.style.display = 'flex';
        }
    }
    document.documentElement.classList.remove("init-collapsed");

    // Restore theme
    const savedTheme = localStorage.getItem("theme") || "dark";
    document.documentElement.setAttribute("data-theme", savedTheme);
    const themeLabel = document.getElementById("theme-label");
    if (themeLabel) themeLabel.textContent = savedTheme === "dark" ? "Dark Mode" : "Light Mode";

    setTimeout(() => document.body.classList.remove("preload"), 100);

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
            .map((c) => `<div class="cast-card" data-tip="${c.name.replace(/"/g, "&quot;")}">
                <div class="cast-avatar-wrap">
                    <img src="${c.image || ""}" alt="${c.name}" onerror="this.src='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22%23333%22%3E%3Cpath d=%22M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z%22/%3E%3C/svg%3E'">
                </div>
                <div class="cast-info">
                    <div class="cast-name">${c.name}</div>
                </div>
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
let healthMonitor = null;

function monitorIframeHealth() {
    if (healthMonitor) clearInterval(healthMonitor);
    const iframe = document.getElementById("movie-iframe");
    if (!iframe) return;

    healthMonitor = setInterval(() => {
        if (!playerStarted) { clearInterval(healthMonitor); return; }
        try {
            // If iframe src got wiped or navigated away, show recovery
            const src = iframe.src;
            if (!src || src === 'about:blank' || src === '') {
                showPlayerRecovery();
                clearInterval(healthMonitor);
            }
        } catch(e) {}
    }, 2000);
}

function showPlayerRecovery() {
    const wrap = document.getElementById("video-wrap");
    if (!wrap || document.getElementById("player-recovery")) return;

    const rec = document.createElement("div");
    rec.id = "player-recovery";
    rec.style.cssText = `
        position: absolute; inset: 0; z-index: 500;
        display: flex; flex-direction: column;
        align-items: center; justify-content: center;
        background: rgba(10,10,13,0.95);
        color: #fff; gap: 20px; text-align: center;
        border-radius: 16px;
    `;
    rec.innerHTML = `
        <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.5"><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="m9 12 2 2 4-4"/></svg>
        <div style="font-family:'Outfit',sans-serif;font-size:1.3rem;font-weight:700;">Player Disconnected</div>
        <div style="font-size:0.9rem;color:rgba(255,255,255,0.5);max-width:280px;">The player source lost connection. Click below to reload.</div>
        <button onclick="reloadPlayer()" style="
            background: var(--primary); color: #fff; border: none;
            padding: 14px 32px; border-radius: 14px;
            font-weight: 700; font-size: 1rem; cursor: pointer;
            display: flex; align-items: center; gap: 10px;
            box-shadow: 0 10px 20px rgba(226,18,33,0.3);
        ">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>
            Reload Player
        </button>
    `;

    // Position relative to video-wrap
    wrap.style.position = "relative";
    wrap.appendChild(rec);
}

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
    window.playerStarted = true; // expose to adshield

    const intro = document.getElementById("player-intro-layer");
    const iframe = document.getElementById("movie-iframe");
    const spin = document.getElementById("player-spinner");
    const playSvg = document.getElementById("player-play-svg");
    const interaction = document.getElementById("player-interaction-layer");

    if (playSvg) {
        playSvg.style.opacity = "0";
        setTimeout(() => playSvg.style.display = "none", 400);
    }
    if (intro) {
        intro.style.opacity = "0";
        setTimeout(() => intro.style.display = "none", 1200);
    }
    if (spin) {
        spin.style.opacity = "0";
        setTimeout(() => spin.style.display = "none", 1200);
    }

    // Phase 1: Make iframe visible but still blocked by the click-shield
    if (iframe) {
        iframe.style.opacity = "1";
        iframe.style.pointerEvents = "none"; // shield handles clicks first
    }

    // Transparent click absorber — catches the FIRST tap (which would be an ad click)
    // then removes itself so subsequent taps reach the real player controls
    const clickShield = document.getElementById("iframe-click-shield");
    if (clickShield) {
        clickShield.style.display = "block";
        clickShield.style.pointerEvents = "auto";
        const absorb = (e) => {
            e.stopImmediatePropagation();
            e.preventDefault();
            clickShield.style.display = "none";
            clickShield.style.pointerEvents = "none";
            if (iframe) iframe.style.pointerEvents = "auto";
        };
        clickShield.addEventListener("click", absorb, { once: true });
        clickShield.addEventListener("touchstart", absorb, { once: true, passive: false });
    }

    // Hide the interaction overlay so the real iframe is reachable
    if (interaction) {
        interaction.style.pointerEvents = "none";
        interaction.style.display = "none";
    }

    trackWatchTime();
    monitorIframeHealth();
}

async function openPlayer(movie) {
    currentMovie = movie;
    currentSourceIndex = 0;
    const btnLabel = document.querySelector("#player-source-btn span");
    if (btnLabel) btnLabel.textContent = "SERVER 1";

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
        interaction.style.display = "flex";
    }

    // Ensure click-shield is hidden at start
    const clickShield = document.getElementById("iframe-click-shield");
    if (clickShield) {
        clickShield.style.display = "none";
        clickShield.style.pointerEvents = "none";
    }

    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";
    loadPlayerSource(movie);
    
    iframe.onload = () => {
        if (spinner) {
            spinner.style.opacity = "0";
            setTimeout(() => spinner.style.display = "none", 400);
        }
        if (playSvg) {
            playSvg.style.display = "block";
            setTimeout(() => { playSvg.style.opacity = "1"; }, 50);
        }

        // Iframe loads hidden (opacity near 0) - can't click yet
        iframe.style.opacity = "0.001";
        iframe.style.pointerEvents = "none";

        // Interaction layer sits on top — tap/click starts playback
        if (interaction) {
            interaction.style.display = "flex";
            interaction.style.pointerEvents = "auto";
            interaction.style.zIndex = "100";
            interaction.style.cursor = "pointer";

            const triggerPlay = (e) => {
                if (e) { e.preventDefault(); e.stopPropagation(); }
                if (!playerStarted) startPlayback();
            };

            interaction.onclick = triggerPlay;
            interaction.addEventListener('touchstart', triggerPlay, { once: true, passive: false });
        }
    };
}

window.closePlayer = () => {
    if (watchTimer) clearInterval(watchTimer);
    if (healthMonitor) clearInterval(healthMonitor);
    watchTimer = null;
    healthMonitor = null;
    window.playerStarted = false;

    const modal = document.getElementById("player-modal");
    const mainContent = document.getElementById("movieDetailsView");
    modal.style.display = "none";
    document.body.style.overflow = "auto";
    if (mainContent) mainContent.style.visibility = "visible";

    const iframe = document.getElementById("movie-iframe");
    if (iframe) { iframe.src = ""; iframe.style.pointerEvents = "none"; iframe.style.opacity = "0"; }

    const interLayer = document.getElementById("player-interaction-layer");
    if (interLayer) { interLayer.style.pointerEvents = "none"; interLayer.style.display = "none"; }

    const clickShield = document.getElementById("iframe-click-shield");
    if (clickShield) { clickShield.style.display = "none"; clickShield.style.pointerEvents = "none"; }

    const recovery = document.getElementById("player-recovery");
    if (recovery) recovery.remove();

    playerStarted = false;
};

window.reloadPlayer = () => {
    const recovery = document.getElementById("player-recovery");
    if (recovery) recovery.remove();
    if (currentMovie) {
        playerStarted = false;
        window.playerStarted = false;
        loadPlayerSource(currentMovie);
        const iframe = document.getElementById("movie-iframe");
        const intro = document.getElementById("player-intro-layer");
        const spinner = document.getElementById("player-spinner");
        if (iframe) { iframe.style.opacity = "0"; iframe.style.pointerEvents = "none"; }
        if (intro) { intro.style.display = "block"; intro.style.opacity = "1"; }
        if (spinner) { spinner.style.display = "block"; spinner.style.opacity = "1"; }
    }
};

function loadPlayerSource(movie) {
    const iframe = document.getElementById("movie-iframe");
    const id = movie.imdb_code || movie.id;
    iframe.src = movieSources[currentSourceIndex](id);
}

window.nextSource = () => {
    currentSourceIndex = (currentSourceIndex + 1) % movieSources.length;
    
    const btnLabel = document.querySelector("#player-source-btn span");
    if (btnLabel) btnLabel.textContent = `SERVER ${currentSourceIndex + 1}`;

    if (currentMovie) {
        playerStarted = false;
        window.playerStarted = false;
        loadPlayerSource(currentMovie);
        
        // Reset UI state for reloading
        const iframe = document.getElementById("movie-iframe");
        const intro = document.getElementById("player-intro-layer");
        const spin = document.getElementById("player-spinner");
        const playBtn = document.getElementById("player-play-svg");
        const interLayer = document.getElementById("player-interaction-layer");
        
        if (iframe) { iframe.style.opacity = "0"; iframe.style.pointerEvents = "none"; }
        if (intro) { intro.style.display = "block"; intro.style.opacity = "1"; }
        if (spin) { spin.style.display = "block"; spin.style.opacity = "1"; }
        if (playBtn) playBtn.style.display = "none";
        if (interLayer) { interLayer.style.display = "flex"; interLayer.style.pointerEvents = "auto"; }
        
        const recovery = document.getElementById("player-recovery");
        if (recovery) recovery.remove();
    }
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
window.toggleWatchlist = async () => {
    if (!currentMovie) return;
    
    const { data: { user } } = await window.supabase.auth.getUser();
    if (!user) {
        window.location.href = 'signin.html';
        return;
    }

    const { data: existing, error } = await window.supabase
        .from('watchlist')
        .select('id')
        .match({ user_id: user.id, content_id: currentMovie.id, type: 'movie' })
        .maybeSingle();

    if (existing) {
        // Already saved — remove immediately
        const { error: delError } = await window.supabase
            .from('watchlist')
            .delete()
            .match({ id: existing.id });
        
        if (!delError) updateWatchlistBtn();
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

window.confirmCommentModal = async () => {
    if (!_pendingWatchlistItem) return;
    
    const { data: { user } } = await window.supabase.auth.getUser();
    if (!user) return;

    const note = document.getElementById("cmNote").value.trim();
    
    const { error } = await window.supabase
        .from('watchlist')
        .insert({
            user_id: user.id,
            content_id: _pendingWatchlistItem.id.toString(),
            title: _pendingWatchlistItem.title,
            image: _pendingWatchlistItem.image,
            type: _pendingWatchlistItem.type === 'series' ? 'tv' : 'movie',
            year: _pendingWatchlistItem.year?.toString(),
            rating: _pendingWatchlistItem.rating?.toString(),
            note: note || ''
        });

    if (error) {
        console.error("Error adding to watchlist:", error.message);
        alert("Error adding to watchlist: " + error.message);
        return;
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
    clone.offsetHeight;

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
    }, 600);
}

async function updateWatchlistBtn() {
    const btn = document.querySelector(".btn-watchlist");
    if (!btn || !currentMovie) return;
    
    const { data: { user } } = await window.supabase.auth.getUser();
    if (!user) {
        btn.classList.remove("active");
        return;
    }

    const { data: existing } = await window.supabase
        .from('watchlist')
        .select('id')
        .match({ user_id: user.id, content_id: currentMovie.id, type: 'movie' })
        .maybeSingle();

    btn.classList.toggle("active", !!existing);
}

window.doSearch = () => {
    const q = document.getElementById("searchInput").value.trim();
    if (q) window.location.href = `search.html?q=${encodeURIComponent(q)}`;
};

window.onload = init;

