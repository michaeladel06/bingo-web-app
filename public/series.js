// ====== SERIES DETAILS — series.js ====== //

const API = window.location.protocol === "file:" || window.location.origin === "null"
  ? "http://localhost:3000"
  : window.location.origin;

// ── UI Helpers ──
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

// ── State ──
let currentSeries = null;
let currentSourceIndex = 0;

const seriesSources = [
    (id, s, e) => `https://vidlink.pro/tv/${id}/${s}/${e}`,
    (id, s, e) => `https://vidsrc.xyz/embed/tv/${id}/${s}/${e}`,
    (id, s, e) => `https://vidsrc.me/embed/tv/${id}/${s}/${e}`,
    (id, s, e) => `https://vidsrc.to/embed/tv/${id}/${s}/${e}`
];
let seriesEpisodes = [];
let selectedSeason = 1;
let selectedEpisode = 1;
let isSynopsisExpanded = false;
let simPage = 1;

const urlParams = new URLSearchParams(window.location.search);
const seriesId = urlParams.get("id");

// ── Init ──
async function init() {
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

  if (!seriesId) return;
  let m = null;
  let episodesData = [];
  try {
    const detailsPromise = seriesId.startsWith("tt")
      ? fetch(`https://api.tvmaze.com/lookup/shows?imdb=${seriesId}`).then(r => r.json())
      : fetch(`https://api.tvmaze.com/shows/${seriesId}`).then(r => r.json());

    const showData = await detailsPromise;

    // Parallel fetch: episodes, seasons, cast, crew, similar
    const [episodesRes, seasonRes, castRes, crewRes] = await Promise.all([
      fetch(`https://api.tvmaze.com/shows/${showData.id}/episodes`),
      fetch(`https://api.tvmaze.com/shows/${showData.id}/seasons`),
      fetch(`https://api.tvmaze.com/shows/${showData.id}/cast`),
      fetch(`https://api.tvmaze.com/shows/${showData.id}/crew`),
    ]);

    episodesData = episodesRes.ok ? await episodesRes.json() : [];
    const seasonsData = seasonRes.ok ? await seasonRes.json() : [];
    const castData = castRes.ok ? await castRes.json() : [];
    const crewData = crewRes.ok ? await crewRes.json() : [];

    const creator = crewData.find(c => c.type === "Creator" || c.type === "Executive Producer");

    // Fetch similar shows (random genre + random page for variety)
    let combined = [];
    if (showData.genres && showData.genres.length > 0) {
      const randomGenre = showData.genres[Math.floor(Math.random() * showData.genres.length)];
      const randomPage = Math.floor(Math.random() * 5);
      const [simRes1, simRes2] = await Promise.all([
        fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(randomGenre)}`),
        fetch(`https://api.tvmaze.com/shows?page=${randomPage}`),
      ]);
      if (simRes1.ok) combined = combined.concat(await simRes1.json());
      if (simRes2.ok) combined = combined.concat((await simRes2.json()).map(s => ({ show: s })));

      // Deduplicate and exclude current show
      const seen = new Set();
      combined = combined.filter(s => {
        const id = s.show?.id;
        if (!id || id === showData.id || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      // Fisher-Yates shuffle
      for (let i = combined.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [combined[i], combined[j]] = [combined[j], combined[i]];
      }
    }
    window.cachedSeriesSimilarData = combined;

    m = {
      id: showData.id,
      title: showData.name,
      year: showData.premiered ? showData.premiered.split("-")[0] : "N/A",
      rating: showData.rating?.average || "N/A",
      seasons: seasonsData.length,
      episodes: episodesData.length,
      summary: showData.summary ? showData.summary.replace(/<[^>]*>/g, "") : "",
      image: showData.image?.original || "",
      background: showData.image?.original || "",
      genres: showData.genres || [],
      imdb_code: showData.externals?.imdb || null,
      director: creator
        ? { name: creator.person.name, image: creator.person.image?.medium || null }
        : null,
      cast: castData.slice(0, 15).map(c => ({
        name: c.person.name,
        image: c.person.image?.medium || null,
      })),
      similar: combined.filter(s => s.show?.id !== showData.id).slice(0, 10).map(s => ({
        id: s.show.id,
        title: s.show.name,
        year: s.show.premiered ? s.show.premiered.split("-")[0] : "N/A",
        rating: s.show.rating?.average || "N/A",
        image: s.show.image ? (s.show.image.original || s.show.image.medium) : "",
        type: "series",
      })),
    };
  } catch (e) {
    console.error("Series load error:", e);
    return;
  }

  currentSeries = m;
  renderPage(m, episodesData);
}

// ── Render Page ──
function renderPage(m, episodesData) {
  document.title = `${m.title} | Bingo`;

  // Title
  const titleEl = document.getElementById("det-title");
  titleEl.textContent = m.title;
  titleEl.classList.remove("skeleton", "skeleton-text");
  titleEl.style.height = "auto";

  // Rating
  const ratingEl = document.getElementById("det-rating");
  ratingEl.textContent = m.rating || "N/A";
  ratingEl.classList.remove("skeleton", "skeleton-text");
  ratingEl.style.width = "auto";

  // Year
  const yearEl = document.getElementById("det-year");
  if (yearEl) {
    yearEl.textContent = m.year || "N/A";
    yearEl.classList.remove("skeleton", "skeleton-text");
    yearEl.style.width = "auto";
  }

  // Series Info (seasons/episodes)
  const runtimeEl = document.getElementById("det-runtime");
  if (runtimeEl) {
    runtimeEl.textContent = `${m.seasons} Seasons • ${m.episodes} Episodes`;
    runtimeEl.classList.remove("skeleton", "skeleton-text");
    runtimeEl.style.width = "auto";
  }

  // Summary
  const summaryEl = document.getElementById("det-summary");
  const readMoreBtn = document.getElementById("read-more-btn");
  summaryEl.textContent = m.summary || "No overview available.";
  summaryEl.classList.remove("skeleton", "skeleton-text", "truncated");
  if (readMoreBtn) {
    readMoreBtn.style.display = "none";
    readMoreBtn.classList.remove("expanded");
    readMoreBtn.querySelector("span").textContent = "Read More";
    setTimeout(() => {
      summaryEl.classList.add("truncated");
      if (summaryEl.scrollHeight > summaryEl.offsetHeight + 5) {
        readMoreBtn.style.display = "flex";
      } else {
        summaryEl.classList.remove("truncated");
      }
    }, 50);
  }

  // Poster
  const posterImg = document.getElementById("det-poster");
  posterImg.onload = () => {
    posterImg.style.opacity = "1";
    document.getElementById("det-poster-container").classList.remove("skeleton");
  };
  posterImg.onerror = () => { posterImg.style.opacity = "1"; };
  posterImg.src = m.image;

  // Backdrop
  const backdropImg = document.getElementById("det-backdrop");
  backdropImg.onload = () => {
    backdropImg.style.opacity = "1";
    document.getElementById("det-header-container").classList.remove("skeleton");
  };
  backdropImg.onerror = () => {
    backdropImg.style.opacity = "1";
    document.getElementById("det-header-container").classList.remove("skeleton");
  };
  backdropImg.src = m.background || m.image;

  // Genres
  document.getElementById("det-genres").innerHTML = (m.genres || [])
    .map(g => `<span class="genre-pill">${g}</span>`)
    .join("");

  // Director / Creator
  const svgFallback = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23333'%3E%3Cpath d='M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z'/%3E%3C/svg%3E";
  const dirEl = document.getElementById("det-director-name");
  const dirImg = document.getElementById("det-director-img");
  if (m.director) {
    if (dirEl) dirEl.textContent = m.director.name || "—";
    if (dirImg) {
      dirImg.src = m.director.image || svgFallback;
      dirImg.onerror = function () { this.src = svgFallback; this.onerror = null; };
      dirImg.style.display = "block";
    }
  }

  // Cast
  const castRow = document.getElementById("det-cast-row");
  if (castRow && m.cast && m.cast.length > 0) {
    castRow.innerHTML = m.cast.map(c => {
      const img = c.image || svgFallback;
      const safeName = c.name.replace(/"/g, "&quot;");
      return `<div class="cast-card" data-tip="${safeName}">
        <div class="cast-avatar-wrap">
          <img src="${img}" onerror="this.onerror=null;this.src='${svgFallback}'" alt="${c.name}">
        </div>
        <div class="cast-info">
          <div class="cast-name">${c.name}</div>
        </div>
      </div>`;
    }).join("");
  }

  // Similar Series
  const simRow = document.getElementById("det-similar-row");
  const simSection = document.getElementById("similar-section");
  if (simSection && simRow && m.similar && m.similar.length > 0) {
    simSection.style.display = "block";
    simRow.innerHTML = m.similar.slice(0, 8).map(renderSimCard).join("");
  } else if (simSection) {
    simSection.style.display = "none";
  }

  // TV Episode Selector
  renderSeriesSelectors(m.seasons, episodesData);

  // Play Now button → open episode modal
  document.getElementById("det-play-btn").onclick = () => openSeriesModal();

  const watchBtn = document.querySelector(".btn-watchlist");
  if (watchBtn) watchBtn.onclick = () => toggleWatchlist();
  updateWatchlistBtn();

  // Trailer button (hidden for series unless YT code exists)
  const trailerBtn = document.getElementById("det-trailer-btn");
  trailerBtn.style.display = "none";
}

// ── Synopsis Toggle ──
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

// ── Series Selectors (Season/Episode Modal) ──
function renderSeriesSelectors(seasonCount, allEpisodes) {
  seriesEpisodes = allEpisodes;
  const dropdownList = document.getElementById("season-dropdown-list");
  const selectBtn = document.getElementById("season-select-btn");
  const container = document.getElementById("season-select-container");
  const label = document.getElementById("current-season-label");

  if (!dropdownList || !selectBtn || !container) return;

  // Toggle Dropdown
  selectBtn.onclick = (e) => {
    e.stopPropagation();
    container.classList.toggle("open");
  };

  // Close dropdown on outside click
  window.addEventListener("click", () => {
    container.classList.remove("open");
  });

  dropdownList.innerHTML = "";
  for (let i = 1; i <= seasonCount; i++) {
    const opt = document.createElement("div");
    opt.className = "season-option" + (i === 1 ? " active" : "");
    opt.textContent = `Season ${i}`;
    opt.onclick = () => {
      selectSeason(i);
      container.classList.remove("open");
    };
    dropdownList.appendChild(opt);
  }

  // Initial load
  selectSeason(1);
}

window.openSeriesModal = () => {
  const modal = document.getElementById("series-modal");
  if (modal) modal.style.display = "flex";
  document.body.style.overflow = "hidden";
};

window.closeSeriesModal = () => {
  const modal = document.getElementById("series-modal");
  if (modal) modal.style.display = "none";
  document.body.style.overflow = "auto";
};

window.selectSeason = (num) => {
  selectedSeason = num;
  const label = document.getElementById("current-season-label");
  if (label) label.textContent = `Season ${num}`;

  // Update background active state for options
  document.querySelectorAll(".season-option").forEach((opt, idx) => {
    opt.classList.toggle("active", idx + 1 === num);
  });

  loadEpisodes(num);
};

window.loadEpisodes = (seasonNum) => {
  selectedSeason = parseInt(seasonNum);
  const grid = document.getElementById("episodes-grid");
  const countEl = document.getElementById("series-ep-count");
  if (grid) grid.innerHTML = "";

  const seasonEps = seriesEpisodes.filter(ep => ep.season === selectedSeason);
  if (countEl) countEl.textContent = `${seasonEps.length} Episodes`;

  seasonEps.forEach(ep => {
    const card = document.createElement("div");
    card.className = "ep-card" + (ep.number === selectedEpisode ? " active" : "");

    const epImage = ep.image?.medium || currentSeries?.image || "https://placehold.co/300x170/1e1f23/888?text=No+Image";
    const epTitle = ep.name || `Episode ${ep.number}`;
    const epDate = ep.airdate
      ? new Date(ep.airdate).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
      : "Unknown Date";

    card.innerHTML = `
      <div class="ep-card-img-wrap">
        <img class="ep-card-img" src="${epImage}" loading="lazy" alt="E${ep.number}"
          onerror="this.onerror=null;this.src='https://placehold.co/300x170/1e1f23/888?text=No+Image';"/>
        <div class="card-play-overlay">
          <div class="play-circle">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>
          </div>
        </div>
        <div class="ep-number-badge">E${ep.number}</div>
      </div>
      <div class="ep-card-info">
        <div class="ep-card-title">${epTitle}</div>
        <div class="ep-card-date">${epDate}</div>
      </div>`;

    card.onclick = () => {
      document.querySelectorAll(".ep-card").forEach(b => b.classList.remove("active"));
      card.classList.add("active");
      selectedEpisode = ep.number;
      window.closeSeriesModal();
      openPlayer(currentSeries);
    };
    if (grid) grid.appendChild(card);
  });
  if (grid) grid.scrollLeft = 0;
};

window.scrollEpisodes = (amount) => {
  const grid = document.getElementById("episodes-grid");
  if (grid) grid.scrollBy({ left: amount, behavior: "smooth" });
};

// ── Player ──
let currentProviderIndex = 0;
let playerStarted = false;
let watchTimer = null;

function trackWatchTime() {
  if (watchTimer) clearInterval(watchTimer);
  watchTimer = setInterval(() => {
    let mins = parseInt(localStorage.getItem("totalWatchedMinutes") || "0");
    localStorage.setItem("totalWatchedMinutes", mins + 1);
  }, 60000);
}

async function openPlayer(series) {
  const modal = document.getElementById("player-modal");
  const mainContent = document.getElementById("movieDetailsView");

  modal.style.display = "flex";
  document.body.style.overflow = "hidden";
  if (mainContent) mainContent.style.visibility = "hidden";

  currentSeries = series;
  currentSourceIndex = 0;
  playerStarted = false;
  
  const btnLabel = document.querySelector("#player-source-btn span");
  if (btnLabel) btnLabel.textContent = "SERVER 1";

  const intro = document.getElementById("player-intro-layer");
  const inter = document.getElementById("player-interaction-layer");
  const iframe = document.getElementById("movie-iframe");
  const backdrop = document.getElementById("player-backdrop");
  const spinner = document.getElementById("player-spinner");
  const playSvg = document.getElementById("player-play-svg");

  if (intro) { intro.style.display = "block"; intro.style.opacity = "1"; intro.style.visibility = "visible"; }
  if (backdrop) backdrop.src = series.background || series.image || "";
  if (spinner) { spinner.style.display = "block"; spinner.style.opacity = "1"; }
  if (playSvg) { playSvg.style.display = "none"; playSvg.style.opacity = "0"; }
  if (inter) { inter.style.pointerEvents = "none"; inter.style.opacity = "1"; }

  if (iframe) {
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";
    loadPlayerSource(series);
  }

  // Reset click-shield
  const clickShield = document.getElementById("iframe-click-shield");
  if (clickShield) {
    clickShield.style.display = "none";
    clickShield.style.pointerEvents = "none";
  }
}

window.startPlayback = () => {
    if (playerStarted) return;
    playerStarted = true;
    window.playerStarted = true;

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

    // Make iframe visible but block with absorber shield first
    if (iframe) {
        iframe.style.opacity = "1";
        iframe.style.pointerEvents = "none";
    }

    // Transparent absorber: catches the first tap (ad bait), then removes itself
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

    if (interaction) {
        interaction.style.pointerEvents = "none";
        interaction.style.display = "none";
    }

    const nextBtn = document.getElementById("next-source-btn");
    if (nextBtn) nextBtn.style.display = "flex";

    trackWatchTime();
};

window.closePlayer = () => {
    if (watchTimer) clearInterval(watchTimer);
    watchTimer = null;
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

    playerStarted = false;
};

function loadPlayerSource(series) {
    const iframe = document.getElementById("movie-iframe");
    const id = series.imdb_code || series.id;
    iframe.src = seriesSources[currentSourceIndex](id, selectedSeason, selectedEpisode);

    // Reset iframe onload logic
    iframe.style.opacity = "0";
    iframe.onload = () => {
        const spinner = document.getElementById("player-spinner");
        const playSvg = document.getElementById("player-play-svg");
        const interLayer = document.getElementById("player-interaction-layer");

        if (spinner) { spinner.style.opacity = "0"; setTimeout(() => spinner.style.display = "none", 400); }

        if (playSvg) {
            playSvg.style.display = "block";
            setTimeout(() => { playSvg.style.opacity = "1"; }, 50);
        }

        // Iframe loads hidden — can't click yet
        iframe.style.opacity = "0.001";
        iframe.style.pointerEvents = "none";

        // Interaction layer on top — tap/click starts playback
        if (interLayer) {
            interLayer.style.display = "flex";
            interLayer.style.pointerEvents = "auto";
            interLayer.style.zIndex = "100";
            interLayer.style.cursor = "pointer";

            const triggerPlay = (e) => {
                if (e) { e.preventDefault(); e.stopPropagation(); }
                if (!playerStarted) startPlayback();
            };

            interLayer.onclick = triggerPlay;
            interLayer.addEventListener('touchstart', triggerPlay, { once: true, passive: false });
        }
    };
}

window.nextSource = () => {
    currentSourceIndex = (currentSourceIndex + 1) % seriesSources.length;
    
    const btnLabel = document.querySelector("#player-source-btn span");
    if (btnLabel) btnLabel.textContent = `SERVER ${currentSourceIndex + 1}`;

    if (currentSeries) {
        playerStarted = false;
        window.playerStarted = false;
        loadPlayerSource(currentSeries);
        
        // Reset UI state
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

window.toggleFullscreen = () => {
  const wrap = document.getElementById("video-wrap");
  if (!document.fullscreenElement) {
    wrap.requestFullscreen().catch(err => console.error(`Fullscreen error: ${err.message}`));
  } else {
    document.exitFullscreen();
  }
};

window.openTrailer = async (code) => {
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
};

// ── Similar Cards ──
function renderSimCard(s) {
  const fallback = "https://placehold.co/300x450/1e1f23/888?text=No+Poster";
  const link = `series.html?id=${s.id}`;
  return `<div class="movie-card" onclick="window.location.href='${link}'">
    <div class="poster-wrap">
      <img src="${s.image}" onerror="this.onerror=null;this.src='${fallback}'" alt="${s.title}" loading="lazy">
      <div class="card-play-overlay">
        <div class="play-circle">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>
        </div>
      </div>
    </div>
    <div class="card-info">
      <div class="card-title">${s.title}</div>
      <div class="card-meta">
        <span>${s.year}</span>
        <span class="meta-rating">IMDb ${s.rating || "N/A"}</span>
      </div>
    </div>
  </div>`;
}

window.loadMoreSimilar = async () => {
  if (!currentSeries) return;
  const btn = document.getElementById("loadMoreSimBtn");
  if (!btn) return;
  btn.textContent = "Loading...";
  btn.disabled = true;

  try {
    simPage++;
    const data = window.cachedSeriesSimilarData || [];
    const startIdx = (simPage - 1) * 4;
    const filtered = data
      .filter(s => s.show?.id != currentSeries.id)
      .slice(startIdx, startIdx + 4)
      .map(s => ({
        id: s.show.id,
        title: s.show.name,
        year: s.show.premiered ? s.show.premiered.split("-")[0] : "N/A",
        rating: s.show.rating?.average || "N/A",
        image: s.show.image ? (s.show.image.original || s.show.image.medium) : "",
        type: "series",
      }));

    if (filtered.length > 0) {
      const row = document.getElementById("det-similar-row");
      if (row) row.innerHTML += filtered.map(renderSimCard).join("");
      btn.textContent = "Load More";
      btn.disabled = false;
    } else {
      btn.style.display = "none";
    }
  } catch (e) {
    console.error(e);
    btn.textContent = "Failed to load";
  }
};

// ── Cast Scroll ──
window.scrollCast = (amount) => {
  const row = document.getElementById("det-cast-row");
  if (row) row.scrollBy({ left: amount, behavior: "smooth" });
};

// ── Tooltip ──
const _ftip = document.createElement("div");
_ftip.id = "crew-ftip";
Object.assign(_ftip.style, {
  position: "fixed", zIndex: "999999", pointerEvents: "none",
  background: "rgba(10,10,13,0.92)", border: "1px solid rgba(255,255,255,0.15)",
  color: "#fff", fontSize: "0.75rem", fontWeight: "500",
  padding: "5px 11px", borderRadius: "7px", whiteSpace: "nowrap",
  opacity: "0", transition: "opacity 0.15s ease",
  transform: "translateX(-50%) translateZ(0)", top: "-100px", left: "-9999px",
});
document.body.appendChild(_ftip);
document.addEventListener("mouseover", (e) => {
  const wrap = e.target.closest("[data-tip]");
  if (!wrap) return;
  _ftip.textContent = wrap.dataset.tip;
  _ftip.style.opacity = "1";
  const r = wrap.getBoundingClientRect();
  requestAnimationFrame(() => {
    const h = _ftip.offsetHeight || 28;
    _ftip.style.top = r.top - h - 10 + "px";
    _ftip.style.left = r.left + r.width / 2 + "px";
  });
});
document.addEventListener("mouseout", (e) => {
  const wrap = e.target.closest("[data-tip]");
  if (!wrap || wrap.contains(e.relatedTarget)) return;
  _ftip.style.opacity = "0";
});

// ── Search ──
const searchCache = {};
let searchDebounce = null;
let searchController = null;

window.handleSearchInput = async () => {
  clearTimeout(searchDebounce);
  const q = document.getElementById("searchInput").value.trim();
  const suggestionsEl = document.getElementById("searchSuggestions");
  if (q.length < 2) { if(suggestionsEl) suggestionsEl.style.display = "none"; return; }
  if (searchCache[q]) { renderSuggestions(searchCache[q]); return; }

  searchDebounce = setTimeout(async () => {
    if (searchController) searchController.abort();
    searchController = new AbortController();
    try {
      const [movies, tvResults] = await Promise.all([
        fetch(`${API}/suggestions?q=${encodeURIComponent(q)}`, { signal: searchController.signal }).then(r => r.ok ? r.json() : []),
        fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`, { signal: searchController.signal }).then(r => r.ok ? r.json() : []),
      ]);
      const series = tvResults.slice(0, 3).map(res => ({
        id: res.show.id, title: res.show.name,
        year: res.show.premiered ? res.show.premiered.split("-")[0] : "N/A",
        image: res.show.image?.medium || "", type: "series",
      }));
      const combined = [...(movies || []).slice(0, 3), ...series];
      searchCache[q] = combined;
      renderSuggestions(combined);
    } catch (err) {
      if (err.name !== "AbortError") console.error("Search error:", err);
    }
  }, 300);
};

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

function viewSuggestion(id, type) {
  window.location.href = type === "series" ? `series.html?id=${id}` : `movie.html?id=${id}`;
}

// --- WATCHLIST ---
window.toggleWatchlist = async () => {
    if (!currentSeries) return;
    
    const { data: { user } } = await window.supabase.auth.getUser();
    if (!user) {
        window.location.href = 'signin.html';
        return;
    }

    const { data: existing, error } = await window.supabase
        .from('watchlist')
        .select('id')
        .match({ user_id: user.id, content_id: currentSeries.id, type: 'tv' })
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
            id: currentSeries.id,
            type: 'tv',
            title: currentSeries.title,
            image: currentSeries.image || '',
            year: currentSeries.year || 'N/A',
            rating: currentSeries.rating || 'N/A'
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
            type: 'tv',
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
    if (!btn || !currentSeries) return;
    
    const { data: { user } } = await window.supabase.auth.getUser();
    if (!user) {
        btn.classList.remove("active");
        return;
    }

    const { data: existing } = await window.supabase
        .from('watchlist')
        .select('id')
        .match({ user_id: user.id, content_id: currentSeries.id, type: 'tv' })
        .maybeSingle();

    btn.classList.toggle("active", !!existing);
}
document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-container")) {
    const el = document.getElementById("searchSuggestions");
    if (el) el.style.display = "none";
  }
});

window.onload = init;
