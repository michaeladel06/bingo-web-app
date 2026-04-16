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

  // ── Smart word-prefix/substring filter ────────────────────────────────────
  // Matches if: every query word is prefix of some title word ("game o" → "Game of Thrones")
  // OR if: the full title contains the full query as a substring ("game of" → "Game of Thrones")
  function matchesPrefixWords(title, q) {
    const titleLower = title.toLowerCase();
    const qLower = q.toLowerCase().trim();

    // Direct substring match (most permissive, catches "game of")
    if (titleLower.includes(qLower)) return true;

    // Word-prefix match: every query word must be a prefix of some title word
    const queryWords = qLower.split(/\s+/).filter(Boolean);
    const titleWords = titleLower.split(/[\s:,.\-_!()'"]+/).filter(Boolean);
    return queryWords.every(qw =>
      titleWords.some(tw => tw.startsWith(qw))
    );
  }

  // ── Get effective search query (complete words only, no trailing partial) ───
  function getSearchQuery(q) {
    const words = q.trim().split(/\s+/);
    // If query ends with a space, all words are complete
    if (q.endsWith(' ')) return q.trim();
    // Otherwise the last word may be partial — search with all complete words
    return words.length > 1 ? words.slice(0, -1).join(' ') : q;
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

    // Show immediate feedback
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
      // Use the full query AND a "prefix" query (complete words only)
      // This means "better ca" searches "better call" style by filtering
      const prefixQ = getSearchQuery(q);
      const queries = [...new Set([q, prefixQ])]; // deduplicate if same

      // Fetch with both queries in parallel
      const fetchMovies = (term) =>
        fetch(`${API}/suggestions?q=${encodeURIComponent(term)}`, { signal: controller.signal })
          .then(r => r.ok ? r.json() : []).catch(() => []);

      const fetchTV = (term) =>
        fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(term)}`, { signal: controller.signal })
          .then(r => r.ok ? r.json() : []).catch(() => []);

      const results = await Promise.all(queries.flatMap(term => [fetchMovies(term), fetchTV(term)]));

      // Merge & deduplicate by id+type
      const seen = new Set();
      let allMovies = [], allTV = [];

      for (let i = 0; i < queries.length; i++) {
        const movies = results[i * 2] || [];
        const tvRaw = results[i * 2 + 1] || [];

        movies.forEach(m => {
          const key = `movie-${m.id}`;
          if (!seen.has(key)) { seen.add(key); allMovies.push(m); }
        });

        tvRaw.forEach(r => {
          const key = `tv-${r.show.id}`;
          if (!seen.has(key)) {
            seen.add(key);
            allTV.push({
              id: r.show.id,
              title: r.show.name,
              year: r.show.premiered ? r.show.premiered.split('-')[0] : 'N/A',
              rating: r.show.rating?.average || null,
              image: r.show.image?.medium || '',
              type: 'tv'
            });
          }
        });
      }

      // Client-side smart filter: "game o" → "Game of Thrones" ✓
      const combined = [...allMovies.slice(0, 20), ...allTV.slice(0, 20)]
        .filter(m => matchesPrefixWords(m.title, q))
        .sort((a, b) => (b.rating || 0) - (a.rating || 0))
        .slice(0, 8);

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
