/**
 * Bingo API Client - Pure Speed Edition
 * Direct-first, then instant fallback.
 */

const BingoAPI = (function() {
    const PROXY = "https://corsproxy.io/?";
    const YTS = "https://yts.mx/api/v2/";
    const TMDB_KEY = '0009fc071d648f0bdda45873071814bb';
    const CACHE_PREFIX = "bingo_cache_";

    function getCache(key) {
        try { const data = sessionStorage.getItem(CACHE_PREFIX + key); if (data) return JSON.parse(data); } catch (e) { }
        return null;
    }
    function setCache(key, data) {
        try { sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify(data)); } catch (e) { }
    }

    async function fetchYTS(endpoint) {
        const cacheData = getCache(endpoint);
        if (cacheData) return cacheData;
        
        try {
            // Attempt 1: Direct (In case the browser/ISP allows it)
            const dRes = await fetch(YTS + endpoint, { mode: 'cors' }).catch(() => null);
            if (dRes && dRes.ok) {
                const dData = await dRes.json();
                if (dData && dData.status === 'ok') { setCache(endpoint, dData); return dData; }
            }

            // Attempt 2: Instant Proxy Fallback (Proven to work)
            const pRes = await fetch(PROXY + encodeURIComponent(YTS + endpoint));
            if (pRes.ok) {
                const pData = await pRes.json();
                if (pData && pData.status === 'ok') { setCache(endpoint, pData); return pData; }
            }
        } catch (e) { console.error("[Bingo] API Error:", e); }
        return null;
    }

    return {
        async browseMovies(params) {
            const qp = new URLSearchParams({ limit: params.limit || 20, page: params.page || 1, sort_by: params.sort_by || 'download_count', order_by: 'desc' });
            if (params.genre && params.genre !== 'all') qp.set('genre', params.genre);
            if (params.q) qp.set('query_term', params.q);
            const data = await fetchYTS(`list_movies.json?${qp.toString()}`);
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
            const data = await fetchYTS(`list_movies.json?query_term=${encodeURIComponent(query)}&limit=8&sort_by=download_count`);
            return (data?.data?.movies || []).map(m => ({
                id: m.id, title: m.title, year: m.year, rating: m.rating, image: m.small_cover_image, type: 'movie'
            }));
        },
        async getMovieDetails(id) {
            const [detData, suggData] = await Promise.all([
                fetchYTS(`movie_details.json?movie_id=${id}&with_cast=true`),
                fetchYTS(`movie_suggestions.json?movie_id=${id}`).catch(() => null)
            ]);
            const m = detData?.data?.movie;
            if (!m) return null;
            let similar = (suggData?.data?.movies || []).map(s => ({ id: s.id, title: s.title, year: s.year, rating: s.rating, image: s.medium_cover_image }));
            let castList = (m.cast || []).map(c => ({ name: c.name, character: c.character_name, image: c.url_small_image }));
            return {
                id: m.id, imdb_code: m.imdb_code, title: m.title, year: m.year, rating: m.rating, runtime: m.runtime,
                genres: m.genres, summary: m.description_full || m.summary, yt_trailer_code: m.yt_trailer_code,
                image: m.large_cover_image || m.medium_cover_image, background: m.background_image, cast: castList, similar: similar
            };
        }
    };
})();

window.safeFetch = async (endpoint) => {
    try {
        const url = new URL(endpoint, 'http://localhost/');
        const path = url.pathname.replace(/^\//, ''); 
        const params = Object.fromEntries(url.searchParams.entries());
        if (path.startsWith('browse')) return await BingoAPI.browseMovies(params);
        if (path.startsWith('search')) return await BingoAPI.search(params.q, params.genre, params.sort_by);
        if (path.startsWith('suggestions')) return await BingoAPI.getSuggestions(params.q);
        if (path.startsWith('details')) return await BingoAPI.getMovieDetails(params.id);
        return null;
    } catch (e) { return null; }
};
