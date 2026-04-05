/**
 * Bingo API Client - Turbo-Race Edition
 * Hits multiple proxies simultaneously. Fastest one wins.
 */

const BingoAPI = (function() {
    const TMDB_KEY = '0009fc071d648f0bdda45873071814bb';
    const CACHE_PREFIX = "bingo_cache_v5_";

    // Unstoppable Proxy List
    const PROXIES = [
        "https://corsproxy.io/?",
        "https://api.allorigins.win/raw?url=",
        "https://api.trackercache.com/v1/proxy?url="
    ];

    const YTS_MIRRORS = [
        "https://yts.mx/api/v2/",
        "https://yts.pm/api/v2/",
        "https://yts.lt/api/v2/"
    ];

    function getCache(key) {
        try { const data = sessionStorage.getItem(CACHE_PREFIX + key); if (data) return JSON.parse(data); } catch (e) { }
        return null;
    }
    function setCache(key, data) {
        try { sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify(data)); } catch (e) { }
    }

    async function fetchTurbo(endpoint, params = {}) {
        const qp = new URLSearchParams(params).toString();
        const apiPath = endpoint + (qp ? '?' + qp : '');
        const cacheKey = apiPath;
        const cached = getCache(cacheKey);
        if (cached) return cached;

        const controllers = [];
        const attempts = [];

        // Race across all proxies and mirrors
        for (const proxy of PROXIES) {
            for (const mirror of YTS_MIRRORS) {
                const controller = new AbortController();
                controllers.push(controller);
                
                const attempt = (async () => {
                    const fullUrl = proxy + encodeURIComponent(mirror + apiPath);
                    const res = await fetch(fullUrl, { signal: controller.signal });
                    if (!res.ok) throw new Error("Slow/Fail");
                    const data = await res.json();
                    if (data && data.status === 'ok') return data;
                    throw new Error("Invalid Format");
                })();
                attempts.push(attempt);
            }
        }

        try {
            const fastestResult = await Promise.any(attempts);
            controllers.forEach(c => c.abort()); // Kill other slow requests
            setCache(cacheKey, fastestResult);
            return fastestResult;
        } catch (e) {
            console.error("[BingoTurbo] All mirrors failed:", e);
            return null;
        }
    }

    return {
        async browseMovies({ genre = 'all', sort_by = 'download_count', page = 1, limit = 20, q }) {
            const data = await fetchTurbo("list_movies.json", { limit, page, sort_by, query_term: q, genre: genre === 'all' ? undefined : genre });
            const movies = data?.data?.movies || [];
            return {
                movies: movies.map(m => ({
                    id: m.id, imdb_code: m.imdb_code, title: m.title, year: m.year, rating: m.rating,
                    genres: m.genres, summary: m.summary, image: m.medium_cover_image, background: m.background_image
                })),
                movie_count: data?.data?.movie_count || 0
            };
        },
        async search(query, genre = 'all', sort_by = 'download_count') { return this.browseMovies({ q: query, genre, sort_by }); },
        async getSuggestions(query) {
            if (!query) return [];
            const data = await fetchTurbo("list_movies.json", { query_term: query, limit: 8, sort_by: 'download_count' });
            return (data?.data?.movies || []).map(m => ({
                id: m.id, title: m.title, year: m.year, rating: m.rating, image: m.small_cover_image, type: 'movie'
            }));
        },
        async getMovieDetails(id) {
            const [detData, suggData] = await Promise.all([
                fetchTurbo("movie_details.json", { movie_id: id, with_cast: 'true' }),
                fetchTurbo("movie_suggestions.json", { movie_id: id }).catch(() => null)
            ]);

            const m = detData?.data?.movie;
            if (!m) return null;

            let similar = (suggData?.data?.movies || []).map(s => ({ id: s.id, title: s.title, year: s.year, rating: s.rating, image: s.medium_cover_image }));
            let castList = (m.cast || []).map(c => ({ name: c.name, character: c.character_name, image: c.url_small_image }));
            let director = { name: 'Unknown', image: null };

            try {
                const tmdbRes = await fetch(`https://api.themoviedb.org/3/search/movie?api_key=${TMDB_KEY}&query=${encodeURIComponent(m.title)}&year=${m.year}`).then(r => r.json());
                const hit = tmdbRes.results?.[0];
                if (hit) {
                    const credits = await fetch(`https://api.themoviedb.org/3/movie/${hit.id}?api_key=${TMDB_KEY}&append_to_response=credits`).then(r => r.json());
                    if (credits.credits) {
                        castList = credits.credits.cast.slice(0, 20).map(c => ({ name: c.name, character: c.character, image: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : null }));
                        const dir = credits.credits.crew.find(cr => cr.job === 'Director');
                        if (dir) director = { name: dir.name, image: dir.profile_path ? `https://image.tmdb.org/t/p/w185${dir.profile_path}` : null };
                    }
                }
            } catch(e) { }

            return {
                id: m.id, imdb_code: m.imdb_code, title: m.title, year: m.year, rating: m.rating, runtime: m.runtime,
                genres: m.genres, summary: m.description_full || m.summary, yt_trailer_code: m.yt_trailer_code,
                image: m.large_cover_image || m.medium_cover_image, background: m.background_image, cast: castList, director: director, similar: similar
            };
        }
    };
})();

window.safeFetch = async (endpoint) => {
    try {
        const url = new URL(endpoint, window.location.origin);
        const path = url.pathname.replace(/^\//, ''); 
        const params = Object.fromEntries(url.searchParams.entries());

        if (path.startsWith('browse')) return await BingoAPI.browseMovies(params);
        if (path.startsWith('search')) return await BingoAPI.search(params.q, params.genre, params.sort_by);
        if (path.startsWith('suggestions')) return await BingoAPI.getSuggestions(params.q);
        if (path.startsWith('details')) return await BingoAPI.getMovieDetails(params.id);
        return null;
    } catch (e) { return null; }
};
