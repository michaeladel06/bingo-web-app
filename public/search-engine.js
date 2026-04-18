/**
 * Bingo Search Engine - Unified, instant search with filter tabs
 * Features:
 *   - Filter tabs: All / Movies / Series inside suggestions
 *   - Suggestions fire on FIRST character typed
 *   - Shows top content by type when focused (empty state)
 *   - Poster thumbnails in suggestions
 *   - Smart word-prefix + substring matching
 *   - Zero-latency cache, aborts stale requests
 */

(function () {

  const API = window.location.protocol === "file:" || window.location.origin === "null"
    ? "http://localhost:3000"
    : window.location.origin;

  const cache = {};
  let controller = null;
  let topMoviesCache = null;
  let activeFilter = 'all'; // 'all' | 'movie' | 'tv'

  // ── Ensure DOM Structure ───────────────────────────────────────────────────
  function ensureStructure(el) {
    if (!el.querySelector('.search-filter-tabs')) {
      el.innerHTML = `
        <div class="search-filter-tabs">
          <button class="search-filter-tab active" onmousedown="event.preventDefault()" onclick="window.__searchSetFilter('all')">✦ All</button>
          <button class="search-filter-tab" onmousedown="event.preventDefault()" onclick="window.__searchSetFilter('movie')">🎬 Movies</button>
          <button class="search-filter-tab" onmousedown="event.preventDefault()" onclick="window.__searchSetFilter('tv')">📺 Series</button>
        </div>
        <div class="search-results-list" id="se-list"></div>
      `;
    }
    
    // Update active tab visuals instantly without tearing down DOM
    const tabs = el.querySelectorAll('.search-filter-tab');
    tabs[0].classList.toggle('active', activeFilter === 'all');
    tabs[1].classList.toggle('active', activeFilter === 'movie');
    tabs[2].classList.toggle('active', activeFilter === 'tv');
  }

  // ── Set filter and refresh ─────────────────────────────────────────────────
  window.__searchSetFilter = function (type) {
    activeFilter = type;
    const input = document.getElementById('searchInput');
    const q = input?.value?.trim();
    const el = document.getElementById('searchSuggestions');
    if (!el) return;
    
    ensureStructure(el);
    if (input) input.focus();

    if (q) {
      if (cache[q]) renderSuggestions(cache[q], q, el);
      else window.handleSearchInput();
    }
    else showTrending(el, true);
  };

  // ── Pre-load top movies & series ───────────────────────────────────────────
  async function preloadTopContent() {
    if (topMoviesCache) return topMoviesCache;
    try {
      const [moviesRes, tvRes] = await Promise.all([
        fetch(`${API}/browse?sort_by=rating&page=1&limit=8`).then(r => r.ok ? r.json() : {}),
        fetch('https://api.tvmaze.com/shows?page=0').then(r => r.ok ? r.json() : [])
      ]);
      const movies = (moviesRes?.movies || []).slice(0, 6).map(m => ({
        id: m.id, title: m.title, year: m.year, rating: m.rating, image: m.image, type: 'movie'
      }));
      const tv = (Array.isArray(tvRes) ? tvRes : [])
        .sort((a, b) => (b.rating?.average || 0) - (a.rating?.average || 0))
        .slice(0, 6).map(s => ({
          id: s.id, title: s.name,
          year: s.premiered ? s.premiered.split('-')[0] : 'N/A',
          rating: s.rating?.average || null,
          image: s.image?.medium || '', type: 'tv'
        }));
      topMoviesCache = { movies, tv };
      return topMoviesCache;
    } catch (e) { return { movies: [], tv: [] }; }
  }

  async function showTrending(el, force = false) {
    const q = document.getElementById('searchInput')?.value?.trim();
    if (q && !force) return;

    ensureStructure(el);
    const listEl = el.querySelector('#se-list');

    if (!topMoviesCache) {
      listEl.innerHTML = `<div class="suggestion-loading"><span class="spinner"></span> Loading...</div>`;
      el.style.display = 'block';
    }

    const { movies, tv } = await preloadTopContent();
    const stillEmpty = !document.getElementById('searchInput')?.value?.trim();
    if (!stillEmpty && !force) return;

    let html = '';

    if (activeFilter === 'all') {
      if (movies.length) html += `<div class="suggestion-section-label">🎬 Top Movies</div>` + movies.slice(0, 4).map(suggestionCard).join('');
      if (tv.length)     html += `<div class="suggestion-section-label" style="margin-top:6px">📺 Top Series</div>` + tv.slice(0, 4).map(suggestionCard).join('');
    } else if (activeFilter === 'movie') {
      html += `<div class="suggestion-section-label">🎬 Top Rated Movies</div>` + (movies.length ? movies.map(suggestionCard).join('') : '<div class="suggestion-section-label">Nothing to show</div>');
    } else {
      html += `<div class="suggestion-section-label">📺 Top Rated Series</div>` + (tv.length ? tv.map(suggestionCard).join('') : '<div class="suggestion-section-label">Nothing to show</div>');
    }

    listEl.innerHTML = html;
    el.style.display = 'block';
  }

  // ── Smart matching ─────────────────────────────────────────────────────────
  function matchesPrefixWords(title, q) {
    const titleLower = title.toLowerCase();
    const qLower = q.toLowerCase().trim();
    if (titleLower.includes(qLower)) return true;
    const queryWords = qLower.split(/\s+/).filter(Boolean);
    const titleWords = titleLower.split(/[\s:,.\-_!()'\"]+/).filter(Boolean);
    return queryWords.every(qw => titleWords.some(tw => tw.startsWith(qw)));
  }

  // Returns array of all query variants to maximise TVMaze candidate pool
  function getSearchQueries(q) {
    const words = q.trim().split(/\s+/).filter(Boolean);
    const variants = new Set();
    variants.add(q.trim()); // full query e.g. "game o"
    if (words.length > 1) {
      variants.add(words.slice(0, -1).join(' ')); // prefix words: "game"
    }
    // Always search by first word alone for broad pool: "game" → Game of Thrones
    if (words.length > 0) variants.add(words[0]);
    return [...variants];
  }

  // ── Main search input handler ──────────────────────────────────────────────
  window.handleSearchInput = async function () {
    const input = document.getElementById('searchInput');
    if (!input) return;
    const q = input.value.trim();
    const el = document.getElementById('searchSuggestions');
    if (!el) return;

    if (!q) { showTrending(el); return; }
    if (cache[q]) { renderSuggestions(cache[q], q, el); return; }

    ensureStructure(el);
    const listEl = el.querySelector('#se-list');

    listEl.innerHTML = `
      <div class="search-suggestion" onclick="window.location.href='search.html?q=${encodeURIComponent(q)}'">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="color:var(--text-dim);flex-shrink:0"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <div class="suggestion-info"><div class="suggestion-title">Search for "<strong>${q}</strong>"</div></div>
      </div>
      <div class="suggestion-loading"><span class="spinner"></span> Searching...</div>
    `;
    el.style.display = 'block';

    if (controller) controller.abort();
    controller = new AbortController();

    try {
      const queries = getSearchQueries(q);

      const fetchMovies = (term) => 
        fetch(`${API}/suggestions?q=${encodeURIComponent(term)}`, { signal: controller.signal })
          .then(r => r.ok ? r.json() : []).catch(() => []);

      const fetchTV = (term) => 
        fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(term)}`, { signal: controller.signal })
          .then(r => r.ok ? r.json() : []).catch(() => []);

      const results = await Promise.all(queries.flatMap(term => [fetchMovies(term), fetchTV(term)]));

      const seen = new Set();
      let allMovies = [], allTV = [];

      for (let i = 0; i < queries.length; i++) {
        const movies = results[i * 2] || [];
        const tvRaw = results[i * 2 + 1] || [];
        movies.forEach(m => {
          const key = `movie-${m.id}`;
          if (!seen.has(key)) { 
            seen.add(key); 
            m.type = 'movie';
            allMovies.push(m); 
          }
        });
        tvRaw.forEach(r => {
          const key = `tv-${r.show.id}`;
          if (!seen.has(key)) {
            seen.add(key);
            allTV.push({ id: r.show.id, title: r.show.name,
              year: r.show.premiered ? r.show.premiered.split('-')[0] : 'N/A',
              rating: r.show.rating?.average || null,
              image: r.show.image?.medium || '', type: 'tv' });
          }
        });
      }

      // No slice before filter — use full pool so e.g. "game o" finds "Game of Thrones"
      const combined = [...allMovies, ...allTV]
        .filter(m => matchesPrefixWords(m.title, q))
        .sort((a, b) => (b.rating || 0) - (a.rating || 0));

      cache[q] = combined;
      renderSuggestions(combined, q, el);
    } catch (e) {
      if (e.name !== 'AbortError') el.style.display = 'none';
    }
  };

  // ── Focus handler ──────────────────────────────────────────────────────────
  window.handleSearchFocus = function () {
    const input = document.getElementById('searchInput');
    const el = document.getElementById('searchSuggestions');
    if (!input || !el) return;
    if (!input.value.trim()) showTrending(el);
  };

  function renderSuggestions(list, q, el) {
    ensureStructure(el);
    const listEl = el.querySelector('#se-list');

    const directSearch = `
      <div class="search-suggestion" onclick="window.location.href='search.html?q=${encodeURIComponent(q)}'">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="color:var(--text-dim);flex-shrink:0"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <div class="suggestion-info"><div class="suggestion-title">Search for "<strong>${q}</strong>"</div></div>
      </div>
    `;

    let filteredList = list;
    if (activeFilter === 'movie') filteredList = list.filter(m => m.type === 'movie');
    else if (activeFilter === 'tv') filteredList = list.filter(m => m.type === 'tv');
    
    filteredList = filteredList.slice(0, 8);

    if (!filteredList || filteredList.length === 0) {
      listEl.innerHTML = directSearch + `<div class="suggestion-section-label">No results found for "${q}"</div>`;
      el.style.display = 'block';
      return;
    }

    const top = filteredList.filter(m => (m.rating || 0) >= 7).slice(0, 4);
    const rest = filteredList.filter(m => !top.includes(m));

    let html = directSearch;
    if (top.length)  html += `<div class="suggestion-section-label">⭐ Top Matches</div>` + top.map(suggestionCard).join('');
    if (rest.length) html += `<div class="suggestion-section-label" style="margin-top:4px">More Results</div>` + rest.map(suggestionCard).join('');

    listEl.innerHTML = html;
    el.style.display = 'block';
  }

  // ── Suggestion card with poster ────────────────────────────────────────────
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

  // ── Close on outside click ────────────────────────────────────────────────
  document.addEventListener('click', (e) => {
    const el = document.getElementById('searchSuggestions');
    if (!el) return;
    if (!e.target.closest('.topbar-search-bar, .search-bar, .search-bar-wrap, .search-results-dropdown'))
      el.style.display = 'none';
  });

  preloadTopContent();

})();
