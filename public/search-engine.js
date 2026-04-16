/**
 * Bingo Search Engine - Unified, instant search with suggestions
 * Features:
 *   - Suggestions fire on FIRST character typed
 *   - Shows top movies & series when input is focused (empty state)
 *   - Poster thumbnails in suggestions
 *   - Zero-latency cache
 *   - Aborts stale requests
 */

(function () {

  const API = window.location.protocol === "file:" || window.location.origin === "null"
    ? "http://localhost:3000"
    : window.location.origin;

  const cache = {};
  let controller = null;
  let topMoviesCache = null;

  // ── Pre-load top movies & series in the background immediately ──────────────
  async function preloadTopContent() {
    if (topMoviesCache) return topMoviesCache;
    try {
      const [moviesRes, tvRes] = await Promise.all([
        fetch(`${API}/browse?sort_by=rating&page=1&limit=8`).then(r => r.ok ? r.json() : {}),
        fetch('https://api.tvmaze.com/shows?page=0').then(r => r.ok ? r.json() : [])
      ]);

      const movies = (moviesRes?.movies || []).slice(0, 4).map(m => ({
        id: m.id, title: m.title, year: m.year,
        rating: m.rating, image: m.image, type: 'movie'
      }));

      const tv = (Array.isArray(tvRes) ? tvRes : [])
        .sort((a, b) => (b.rating?.average || 0) - (a.rating?.average || 0))
        .slice(0, 4).map(s => ({
          id: s.id,
          title: s.name,
          year: s.premiered ? s.premiered.split('-')[0] : 'N/A',
          rating: s.rating?.average || null,
          image: s.image?.medium || '',
          type: 'tv'
        }));

      topMoviesCache = { movies, tv };
      return topMoviesCache;
    } catch (e) {
      return { movies: [], tv: [] };
    }
  }

  // ── Show "Trending" panel when input is focused and empty ──────────────────
  async function showTrending(el) {
    const q = document.getElementById('searchInput')?.value?.trim();
    if (q && q.length > 0) return; // don't overwrite active query

    el.innerHTML = `<div class="suggestion-section-label">🔥 Trending Now</div>
      <div class="suggestion-loading"><span class="spinner"></span> Loading...</div>`;
    el.style.display = 'block';

    const { movies, tv } = await preloadTopContent();
    if (!movies.length && !tv.length) { el.style.display = 'none'; return; }

    const currentQ = document.getElementById('searchInput')?.value?.trim();
    if (currentQ && currentQ.length > 0) return; // user started typing, abort

    el.innerHTML = `
      <div class="suggestion-section-label">🎬 Top Movies</div>
      ${movies.map(m => suggestionCard(m)).join('')}
      <div class="suggestion-section-label" style="margin-top:6px">📺 Top Series</div>
      ${tv.map(m => suggestionCard(m)).join('')}
    `;
  }

  // ── Main search input handler ──────────────────────────────────────────────
  window.handleSearchInput = async function () {
    const input = document.getElementById('searchInput');
    if (!input) return;
    const q = input.value.trim();
    const el = document.getElementById('searchSuggestions');
    if (!el) return;

    // Empty → show trending
    if (!q) {
      showTrending(el);
      return;
    }

    // Check instant cache first
    if (cache[q]) {
      renderSuggestions(cache[q], q, el);
      return;
    }

    // Show skeleton while fetching
    el.innerHTML = `
      <div class="search-suggestion" onclick="window.location.href='search.html?q=${encodeURIComponent(q)}'">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="color:var(--text-dim);flex-shrink:0"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <div class="suggestion-info"><div class="suggestion-title">Search for "<strong>${q}</strong>"</div></div>
      </div>
      <div class="suggestion-section-label" style="margin-top:4px">Searching...</div>
    `;
    el.style.display = 'block';

    // Cancel stale requests
    if (controller) controller.abort();
    controller = new AbortController();

    try {
      const [moviesRes, tvRes] = await Promise.all([
        fetch(`${API}/suggestions?q=${encodeURIComponent(q)}`, { signal: controller.signal })
          .then(r => r.ok ? r.json() : []),
        fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`, { signal: controller.signal })
          .then(r => r.ok ? r.json() : [])
      ]);

      const tv = (tvRes || []).slice(0, 3).map(r => ({
        id: r.show.id,
        title: r.show.name,
        year: r.show.premiered ? r.show.premiered.split('-')[0] : 'N/A',
        rating: r.show.rating?.average || null,
        image: r.show.image?.medium || '',
        type: 'tv'
      }));

      const movies = (moviesRes || []).slice(0, 4);

      // Sort by rating, top results first
      const combined = [...movies, ...tv].sort((a, b) => (b.rating || 0) - (a.rating || 0));
      cache[q] = combined;
      renderSuggestions(combined, q, el);
    } catch (e) {
      if (e.name !== 'AbortError') {
        el.style.display = 'none';
      }
    }
  };

  // ── Handle focus on input (show trending) ─────────────────────────────────
  window.handleSearchFocus = function () {
    const input = document.getElementById('searchInput');
    const el = document.getElementById('searchSuggestions');
    if (!input || !el) return;
    if (!input.value.trim()) {
      showTrending(el);
    }
  };

  // ── Render suggestion list ─────────────────────────────────────────────────
  function renderSuggestions(list, q, el) {
    const directSearch = `
      <div class="search-suggestion" onclick="window.location.href='search.html?q=${encodeURIComponent(q)}'">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="color:var(--text-dim);flex-shrink:0"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <div class="suggestion-info"><div class="suggestion-title">Search for "<strong>${q}</strong>"</div></div>
      </div>
    `;

    if (!list || list.length === 0) {
      el.innerHTML = directSearch + `<div class="suggestion-section-label">No results found</div>`;
      el.style.display = 'block';
      return;
    }

    const top = list.filter(m => (m.rating || 0) >= 7).slice(0, 3);
    const rest = list.filter(m => !top.includes(m));

    let html = directSearch;

    if (top.length) {
      html += `<div class="suggestion-section-label">⭐ Top Matches</div>`;
      html += top.map(m => suggestionCard(m)).join('');
    }
    if (rest.length) {
      html += `<div class="suggestion-section-label" style="margin-top:4px">More Results</div>`;
      html += rest.map(m => suggestionCard(m)).join('');
    }

    el.innerHTML = html;
    el.style.display = 'block';
  }

  // ── Build a single suggestion card with poster ─────────────────────────────
  function suggestionCard(m) {
    const url = m.type === 'tv' ? `series.html?id=${m.id}` : `movie.html?id=${m.id}`;
    const badgeColor = m.type === 'tv' ? '#6366f1' : 'var(--red)';
    const posterFallback = `https://placehold.co/60x90/1e1f23/888?text=${encodeURIComponent(m.title?.charAt(0) || '?')}`;
    return `
      <div class="search-suggestion search-suggestion-rich" onclick="window.location.href='${url}'">
        <img class="suggestion-poster" src="${m.image || posterFallback}" onerror="this.src='${posterFallback}'" loading="lazy">
        <div class="suggestion-info">
          <div class="suggestion-title">${m.title}</div>
          <span class="suggestion-meta">
            ${m.year || ''}
            <span style="background:${badgeColor}; color:#fff; padding:1px 6px; border-radius:4px; font-size:0.6rem; font-weight:700; margin-left:4px">${m.type === 'tv' ? 'SERIES' : 'MOVIE'}</span>
            ${m.rating ? `<span style="margin-left:4px">⭐ ${m.rating}</span>` : ''}
          </span>
        </div>
      </div>
    `;
  }

  // ── Close suggestions on outside click ────────────────────────────────────
  document.addEventListener('click', (e) => {
    const el = document.getElementById('searchSuggestions');
    if (!el) return;
    const bar = e.target.closest('.topbar-search-bar, .search-bar');
    if (!bar) el.style.display = 'none';
  });

  // ── Pre-load top content immediately ──────────────────────────────────────
  preloadTopContent();

})();
