// ====== UI & NAVIGATION LOGIC ====== //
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

const API =
  window.location.protocol === "file:" || window.location.origin === "null"
    ? "http://localhost:3000"
    : window.location.origin;

const safeFetch = async (endpoint) => {
  try {
    const res = await fetch(`${API}/${endpoint}`);
    if (res.ok) return await res.json();
    throw new Error("API failed");
  } catch (err) {
    console.error("Fetch error:", err);
    return null;
  }
};

let tvEpisodes = [];
let selectedSeason = 1;
let selectedEpisode = 1;
let currentMovie = null;
const urlParams = new URLSearchParams(window.location.search);
const movieId = urlParams.get("id");
const movieType = urlParams.get("type") || "movie";

let isSynopsisExpanded = false;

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
  const detailsView = document.getElementById("movieDetailsView");
  // Sidebar active state
  if (movieType === "tv") {
    const navMovies = document.getElementById("nav-movies");
    const navTv = document.getElementById("nav-tvshows");
    if (navMovies) navMovies.classList.remove("active");
    if (navTv) navTv.classList.add("active");

    // Add TV-specific class for styling (like blur)
    if (detailsView) detailsView.classList.add("is-tv-show");
  } else {
    if (detailsView) detailsView.classList.remove("is-tv-show");
  }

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

  if (!movieId) return;

  let m = null;
  let episodesData = [];
  if (movieType === "tv") {
    // Fetch from TVMaze
    try {
      const detailsPromise = movieId.startsWith("tt")
        ? fetch(`https://api.tvmaze.com/lookup/shows?imdb=${movieId}`).then(r => r.json())
        : fetch(`https://api.tvmaze.com/shows/${movieId}`).then(r => r.json());

      const showData = await detailsPromise;

      // Fetch episodes for count
      const episodesRes = await fetch(`https://api.tvmaze.com/shows/${showData.id}/episodes`);
      episodesData = await episodesRes.json();
      const seasonRes = await fetch(`https://api.tvmaze.com/shows/${showData.id}/seasons`);
      const seasonsData = await seasonRes.json();

      // Map TVMaze to our standard format
      m = {
        id: showData.id,
        title: showData.name,
        year: showData.premiered ? showData.premiered.split("-")[0] : "N/A",
        rating: showData.rating ? showData.rating.average : "N/A",
        seasons: seasonsData.length,
        episodes: episodesData.length,
        summary: showData.summary ? showData.summary.replace(/<[^>]*>/g, "") : "",
        image: showData.image ? showData.image.original : "",
        background: showData.image ? showData.image.original : "",
        genres: showData.genres || [],
        imdb_code: showData.externals ? showData.externals.imdb : null,
        type: "tv"
      };
    } catch (e) {
      console.error("TV Metadata Load Error:", e);
    }
  } else {
    m = await safeFetch(`details?id=${movieId}`);
  }

  if (!m) return;
  currentMovie = m;

  document.title = `${m.title} | Adze.DESIGN`;

  const titleEl = document.getElementById("det-title");
  titleEl.textContent = m.title;
  titleEl.classList.remove("skeleton", "skeleton-text");
  titleEl.style.height = "auto";

  const ratingEl = document.getElementById("det-rating");
  ratingEl.textContent = m.rating || "N/A";
  ratingEl.classList.remove("skeleton", "skeleton-text");
  ratingEl.style.width = "auto";

  const yearEl = document.getElementById("det-year");
  if (yearEl) {
    yearEl.textContent = m.year || "N/A";
    yearEl.classList.remove("skeleton", "skeleton-text");
    yearEl.style.width = "auto";
  }

  const runtimeEl = document.getElementById("det-runtime");
  const runtimeLabel = document.querySelector('.det-stat:nth-child(2) .stat-label');
  if (runtimeEl) {
    if (movieType === "tv") {
      if (runtimeLabel) runtimeLabel.textContent = "Series Info";
      runtimeEl.textContent = `${m.seasons} Seasons • ${m.episodes} Episodes`;
    } else {
      let runtimeStr = m.runtime ? `${m.runtime} min` : "N/A";
      if (m.runtime) {
        const hrs = Math.floor(m.runtime / 60);
        const mins = m.runtime % 60;
        runtimeStr += ` (${hrs}h ${mins}m)`;
      }
      runtimeEl.textContent = runtimeStr;
    }
    runtimeEl.classList.remove("skeleton", "skeleton-text");
    runtimeEl.style.width = "auto";
  }

  // Synopsis Read More
  const summaryEl = document.getElementById("det-summary");
  const readMoreBtn = document.getElementById("read-more-btn");
  summaryEl.textContent = m.summary || "No overview available.";
  summaryEl.classList.remove("skeleton", "skeleton-text", "truncated");

  if (readMoreBtn) {
    readMoreBtn.style.display = "none";
    readMoreBtn.classList.remove("expanded");
    readMoreBtn.querySelector("span").textContent = "Read More";

    // Detect if text needs truncation
    setTimeout(() => {
      summaryEl.classList.add("truncated");
      if (summaryEl.scrollHeight > summaryEl.offsetHeight + 5) {
        readMoreBtn.style.display = "flex";
      } else {
        summaryEl.classList.remove("truncated");
      }
    }, 50);
  }

  const posterImg = document.getElementById("det-poster");
  posterImg.src = m.image;
  posterImg.onload = () => {
    posterImg.style.opacity = "1";
    document
      .getElementById("det-poster-container")
      .classList.remove("skeleton");
  };

  const backdropImg = document.getElementById("det-backdrop");
  backdropImg.src = m.background || m.image;
  backdropImg.onload = () => {
    backdropImg.style.opacity = "1";
    document
      .getElementById("det-header-container")
      .classList.remove("skeleton");
  };

  document.getElementById("det-genres").innerHTML = (m.genres || [])
    .map((g) => `<span class="genre-pill">${g}</span>`)
    .join("");

  // Populate Director
  const dirEl = document.getElementById("det-director-name");
  const dirImg = document.getElementById("det-director-img");
  const svgFallback =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23333'%3E%3Cpath d='M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z'/%3E%3C/svg%3E";

  if (m.director) {
    if (dirEl) dirEl.textContent = m.director.name || "—";
    if (dirImg) {
      dirImg.src = m.director.image || svgFallback;
      dirImg.onerror = function () {
        this.src = svgFallback;
        this.onerror = null;
      };
      dirImg.style.display = "block";
    }
  }

  const castRow = document.getElementById("det-cast-row");
  if (castRow && m.cast && m.cast.length > 0) {
    castRow.innerHTML = m.cast
      .map((c) => {
        const img = c.image || svgFallback;
        const safeName = c.name.replace(/"/g, "&quot;");
        return `<div class="crew-avatar-wrap" style="flex-shrink:0;" data-tip="${safeName}">
                        <img src="${img}" onerror="this.onerror=null;this.src='${svgFallback}'" alt="${c.name}" style="width:72px;height:72px;border-radius:50%;object-fit:cover;border:2px solid rgba(255,255,255,0.07);background:#1a1a1a;">
                    </div>`;
      })
      .join("");
  }

  // Set director tooltip
  const dirWrap = document.querySelector(".crew-director .crew-avatar-wrap");
  if (dirWrap && m.director) dirWrap.dataset.tip = m.director.name || "";

  // Render Similar Movies
  const simSection = document.querySelector(".similar-movies-section");
  const simRow = document.getElementById("det-similar-row");
  if (m.similar && m.similar.length > 0) {
    simSection.style.display = "block";
    simRow.innerHTML = m.similar
      .slice(0, 4)
      .map((s) => renderSimCard(s))
      .join("");
    document.getElementById("loadMoreSimBtn").style.display = "block";
  } else {
    simSection.style.display = "none";
  }

  if (movieType === "tv") {
    document.getElementById("tv-controls").style.display = "block";
    renderTvSelectors(m.seasons, episodesData);
  }

  document.getElementById("det-play-btn").onclick = () => openPlayer(m);

  // Setup Trailer
  const trailerBtn = document.getElementById("det-trailer-btn");
  if (m.yt_trailer_code) {
    trailerBtn.style.display = "flex";
    trailerBtn.onclick = () => openTrailer(m.yt_trailer_code);
  } else {
    trailerBtn.style.display = "none";
  }
}

function renderTvSelectors(seasonCount, allEpisodes) {
  tvEpisodes = allEpisodes;
  const list = document.getElementById("season-list");
  list.innerHTML = "";

  for (let i = 1; i <= seasonCount; i++) {
    const btn = document.createElement("button");
    btn.className = "tv-dropdown-item" + (i === 1 ? " active" : "");
    btn.textContent = `Season ${i}`;
    btn.onclick = () => selectSeason(i);
    list.appendChild(btn);
  }

  // Load first season by default
  loadEpisodes(1);
}

window.toggleTvDropdown = (e) => {
  e.stopPropagation();
  const wrap = document.getElementById("season-dropdown-wrap");
  wrap.classList.toggle("open");
};

// Close dropdown on outside click
document.addEventListener("click", () => {
  const wrap = document.getElementById("season-dropdown-wrap");
  if (wrap) wrap.classList.remove("open");
});

window.selectSeason = (num) => {
  selectedSeason = num;
  isEpisodesExpanded = false; // Reset on season change
  document.getElementById("current-season-label").textContent = `Season ${num}`;
  document.querySelectorAll(".tv-dropdown-item").forEach((btn, i) => {
    btn.classList.toggle("active", (i + 1) === num);
  });
  document.getElementById("season-dropdown-wrap").classList.remove("open");
  loadEpisodes(num);
};

let isEpisodesExpanded = false;

window.toggleExpandEpisodes = () => {
  isEpisodesExpanded = !isEpisodesExpanded;
  const btn = document.querySelector(".see-more-btn");
  if (btn) {
    btn.classList.toggle("expanded", isEpisodesExpanded);
    btn.querySelector("span").textContent = isEpisodesExpanded ? "SHOW LESS" : "SEE MORE";
  }
  loadEpisodes(selectedSeason);
};

window.loadEpisodes = (seasonNum) => {
  selectedSeason = parseInt(seasonNum);
  const grid = document.getElementById("episodes-grid");
  const countEl = document.getElementById("tv-ep-count");
  const seeMoreContainer = document.getElementById("see-more-container");

  grid.innerHTML = "";

  const seasonEps = tvEpisodes.filter(ep => ep.season === selectedSeason);
  countEl.textContent = `${seasonEps.length} Episodes`;

  const displayedEps = isEpisodesExpanded ? seasonEps : seasonEps.slice(0, 10);

  if (seasonEps.length > 10) {
    seeMoreContainer.style.display = "flex";
  } else {
    seeMoreContainer.style.display = "none";
  }

  displayedEps.forEach(ep => {
    const btn = document.createElement("button");
    btn.className = "episode-btn" + (ep.number === selectedEpisode ? " active" : "");
    btn.textContent = ep.number;
    btn.title = ep.name;
    btn.onclick = () => {
      document.querySelectorAll(".episode-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      selectedEpisode = ep.number;
      startPlayback();
    };
    grid.appendChild(btn);
  });
};

async function openTrailer(code) {
  const modal = document.getElementById("player-modal");
  const iframe = document.getElementById("movie-iframe");
  const thumb = document.getElementById("player-thumb");

  modal.style.display = "flex";
  document.body.style.overflow = "hidden";

  // Auto hide thumb
  if (thumb) thumb.style.display = "none";

  const isLocalFile = window.location.protocol === "file:";
  if (isLocalFile) {
    console.warn(
      "Trailers may not play via file:// protocol. Use http://localhost:3000 instead.",
    );
  }

  if (iframe) {
    iframe.style.zIndex = "3";
    iframe.src = "about:blank";

    setTimeout(() => {
      // Only pass origin if running on a real server (YouTube requirement)
      const origin = isLocalFile
        ? ""
        : `&origin=${encodeURIComponent(window.location.origin)}`;
      iframe.src = `https://www.youtube-nocookie.com/embed/${code}?autoplay=1&rel=0&modestbranding=1${origin}`;
      iframe.setAttribute(
        "allow",
        "autoplay; encrypted-media; gyroscope; picture-in-picture",
      );
    }, 100);
  }
}

function renderSimCard(s) {
  const fallback = "https://placehold.co/300x450/1e1f23/888?text=No+Poster";
  return `
            <div class="movie-card" onclick="window.location.href='?id=${s.id}'">
                <div class="poster-wrap">
                    <img src="${s.image}" onerror="this.onerror=null;this.src='${fallback}'" alt="${s.title}" loading="lazy">
                    <div class="card-play-overlay">
                        <div class="play-circle">
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff">
                                <path d="M8 5v14l11-7z" />
                            </svg>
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

let simPage = 1;
async function loadMoreSimilar() {
  if (!currentMovie || !currentMovie.genres || currentMovie.genres.length === 0)
    return;
  const btn = document.getElementById("loadMoreSimBtn");
  btn.textContent = "Loading...";
  btn.disabled = true;

  try {
    simPage++;
    const genre = currentMovie.genres[0];
    // Fetch 5 to ensure we have 4 left if current movie is in the set
    const res = await safeFetch(
      `browse?genre=${encodeURIComponent(genre)}&page=${simPage}&limit=5`,
    );
    if (res && res.movies && res.movies.length > 0) {
      const row = document.getElementById("det-similar-row");
      const filtered = res.movies
        .filter((m) => m.id != currentMovie.id)
        .slice(0, 4);
      row.innerHTML += filtered.map((s) => renderSimCard(s)).join("");
      btn.textContent = "Load More";
      btn.disabled = false;
    } else {
      btn.style.display = "none";
    }
  } catch (e) {
    console.error(e);
    btn.textContent = "Failed to load";
  }
}

window.scrollCast = (amount) => {
  const row = document.getElementById("det-cast-row");
  if (row) row.scrollBy({ left: amount, behavior: "smooth" });
};

// ── Body-level tooltip: escapes ALL overflow & stacking contexts ──
const _ftip = document.createElement("div");
_ftip.id = "crew-ftip";
Object.assign(_ftip.style, {
  position: "fixed",
  zIndex: "999999",
  pointerEvents: "none",
  background: "rgba(10,10,13,0.92)",
  border: "1px solid rgba(255,255,255,0.15)",
  color: "#fff",
  fontSize: "0.75rem",
  fontWeight: "500",
  padding: "5px 11px",
  borderRadius: "7px",
  whiteSpace: "nowrap",
  opacity: "0",
  transition: "opacity 0.15s ease",
  transform: "translateX(-50%) translateZ(0)",
  top: "-100px",
  left: "-9999px",
});
document.body.appendChild(_ftip);

document.addEventListener("mouseover", (e) => {
  const wrap = e.target.closest("[data-tip]");
  if (!wrap) return;
  // Don't re-trigger when moving between children
  if (wrap === e.relatedTarget || wrap.contains(e.relatedTarget)) return;

  _ftip.textContent = wrap.dataset.tip;
  _ftip.style.opacity = "1";

  const r = wrap.getBoundingClientRect();
  // Position above the avatar center; read offsetHeight after text is set
  requestAnimationFrame(() => {
    const h = _ftip.offsetHeight || 28;
    _ftip.style.top = r.top - h - 10 + "px";
    _ftip.style.left = r.left + r.width / 2 + "px";
  });
});

document.addEventListener("mouseout", (e) => {
  const wrap = e.target.closest("[data-tip]");
  if (!wrap) return;
  // Only hide when truly leaving the wrap (not moving to a child)
  if (wrap.contains(e.relatedTarget)) return;
  _ftip.style.opacity = "0";
});

let currentProviderIndex = 0;
let currentImdbCode = null;
let playerStarted = false;

async function openPlayer(movie) {
  const modal = document.getElementById("player-modal");
  const mainContent = document.getElementById("movieDetailsView");
  
  modal.style.display = "flex";
  document.body.style.overflow = "hidden";
  if (mainContent) mainContent.style.visibility = "hidden"; // Hide background for GPU relief

  currentMovie = movie; // Crucial: Update global currentMovie for loadProvider
  currentImdbCode = movie.imdb_code;
  playerStarted = false;

  // 1. Reset Layers
  const intro = document.getElementById("player-intro-layer");
  const inter = document.getElementById("player-interaction-layer");
  const iframe = document.getElementById("movie-iframe");
  const backdrop = document.getElementById("player-backdrop");
  const spinner = document.getElementById("player-spinner");
  const playSvg = document.getElementById("player-play-svg");

  if (intro) {
      intro.style.display = "block";
      intro.style.opacity = "1";
      intro.style.visibility = "visible";
  }
  if (backdrop) backdrop.src = movie.background || movie.image || "";
  if (spinner) {
      spinner.style.display = "block";
      spinner.style.opacity = "1";
      spinner.style.transform = "scale(1)";
  }
  if (playSvg) {
      playSvg.style.display = "none";
      playSvg.style.opacity = "0";
      playSvg.style.transform = "scale(0.5)";
  }
  
  if (inter) {
      inter.style.pointerEvents = "none"; 
      inter.style.opacity = "1"; // Interaction layer container should be visible
  }

  if (iframe) {
    iframe.src = "";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";

    // 2. Pre-load Logic
    let isReady = false;
    iframe.onload = () => {
      if (isReady || playerStarted) return;
      isReady = true;

      // Smooth transition from Spinner to Play Icon
      if (spinner) {
          spinner.style.opacity = "0";
          spinner.style.transform = "scale(0.5)";
          setTimeout(() => spinner.style.display = "none", 400);
      }
      if (playSvg) {
          playSvg.style.display = "block";
          // Small delay to trigger the CSS transition
          setTimeout(() => {
              playSvg.style.opacity = "1";
              playSvg.style.transform = "scale(1)";
          }, 50);
      }
      
      // Prime interaction ONLY when ready
      if (inter) {
          inter.style.pointerEvents = "auto";
      }
      
      iframe.style.opacity = "0.001"; // Microscopic transparency
      iframe.style.pointerEvents = "auto";
      iframe.style.background = "black"; // Show black background only when primed
      
      // Detach the 'One-Click' guardian
      const trigger = () => {
         if (document.activeElement === iframe && !playerStarted) {
            startPlayback();
            window.removeEventListener("blur", trigger);
         }
      };
      window.addEventListener("blur", trigger);
    };

    loadProvider("vidsrc");
  }
}

window.startPlayback = () => {
  if (playerStarted) return;
  playerStarted = true;

  // Immediately switch play icon back to spinner for 'Processing' feedback
  const spinner = document.getElementById("player-spinner");
  const playSvg = document.getElementById("player-play-svg");
  
  if (playSvg) {
      playSvg.style.opacity = "0";
      playSvg.style.transform = "scale(0.5)";
      setTimeout(() => playSvg.style.display = "none", 400);
  }
  if (spinner) {
      spinner.style.display = "block";
      setTimeout(() => {
          spinner.style.opacity = "1";
          spinner.style.transform = "scale(1)";
      }, 50);
  }

  // Minimal delay to let video start, then slow cinematic reveal
  setTimeout(() => {
    const intro = document.getElementById("player-intro-layer");
    const iframe = document.getElementById("movie-iframe");
    const shield = document.getElementById("iframe-shield");
    const spinner = document.getElementById("player-spinner");

    if (intro) {
      intro.style.opacity = "0";
      setTimeout(() => intro.style.display = "none", 1500);
    }
    if (spinner) {
      spinner.style.opacity = "0";
      setTimeout(() => spinner.style.display = "none", 1500);
    }
    if (iframe) iframe.style.opacity = "1";
    if (shield) shield.style.display = "none";

    const nextBtn = document.getElementById("next-source-btn");
    if (nextBtn) nextBtn.style.display = "flex";
  }, 1200);
};

function loadProvider(sourceId) {
  const providers = {
    vidsrc: {
      movie: `https://vidsrc.me/embed/movie?imdb=${currentMovie.imdb_code || currentMovie.id}&autoplay=1`,
      tv: `https://vidsrc.me/embed/tv?imdb=${currentMovie.imdb_code || currentMovie.id}&s=${selectedSeason}&e=${selectedEpisode}&autoplay=1`,
    },
    vidsrc_xyz: {
      movie: `https://vidsrc.xyz/embed/movie/${currentMovie.imdb_code || currentMovie.id}?autoplay=1`,
      tv: `https://vidsrc.xyz/embed/tv/${currentMovie.imdb_code || currentMovie.id}/${selectedSeason}/${selectedEpisode}?autoplay=1`,
    }
  };

  const provider = providers[sourceId] || providers.vidsrc;
  const url = movieType === "tv" ? provider.tv : provider.movie;

  const iframe = document.getElementById("movie-iframe");
  iframe.src = url;

  // Update UI to show current source
  document.querySelectorAll(".quality-btn").forEach(btn => {
    btn.classList.toggle("active", btn.id === `src-${sourceId}`);
  });
}

window.closePlayer = () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
  const modal = document.getElementById("player-modal");
  const mainContent = document.getElementById("movieDetailsView");
  
  modal.style.display = "none";
  document.body.style.overflow = "auto"; // Re-enable scrolling
  if (mainContent) mainContent.style.visibility = "visible";
  document.getElementById("movie-iframe").src = "";
};

window.toggleFullscreen = () => {
  const wrap = document.getElementById("video-wrap");
  if (!document.fullscreenElement) {
    wrap.requestFullscreen().catch((err) => {
      console.error(
        `Error attempting to enable full-screen mode: ${err.message}`,
      );
    });
  } else {
    document.exitFullscreen();
  }
};

window.onload = init;

// --- SEARCH GLOBAL (OPTIMIZED) ---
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

  if (searchCache[q]) {
    renderSuggestions(searchCache[q]);
    return;
  }

  searchDebounce = setTimeout(async () => {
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
                        <span class="suggestion-meta">${m.year}${m.type === 'tv' ? ' • TV Show' : ''}</span>
                        <img src="${m.image}" class="suggestion-img">
                    </div>
                </div>
            `;
      }
    )
    .join("");
  el.style.display = "block";
}

function doSearch() {
  const q = document.getElementById("searchInput").value.trim();
  if (q) window.location.href = `search.html?q=${encodeURIComponent(q)}`;
}

function viewSuggestion(id, type) {
  const url = type === "tv" ? `movie.html?id=${id}&type=tv` : `movie.html?id=${id}`;
  window.location.href = url;
}

document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-container")) {
    const el = document.getElementById("searchSuggestions");
    if (el) el.style.display = "none";
  }
});

window.onload = init;
