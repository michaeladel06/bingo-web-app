/**
 * Bingo API Client - Pure Client-Side Data Fetching
 * Eliminates the need for a Node.js/npm server.
 */

const BingoAPI = (function() {
    // Array of proxies to try
    const PROXIES = [
        "https://corsproxy.io/?",
        "https://api.trackercache.com/v1/proxy?url=", // Fallback
        "https://api.allorigins.win/raw?url="
    ];
    
    // YTS Mirrors
    const YTS_MIRRORS = [
        "https://yts.mx/api/v2/",
        "https://yts.pm/api/v2/",
        "https://yts.lt/api/v2/"
    ];
    
    const TMDB_KEY = '0009fc071d648f0bdda45873071814bb';
    const CACHE_PREFIX = "bingo_cache_";

    // ── CACHE UTILS ──
    function getCache(key) {
        try {
            const data = sessionStorage.getItem(CACHE_PREFIX + key);
            if (data) {
                console.log(`[BingoAPI] Cache HIT for: ${key}`);
                return JSON.parse(data);
            }
        } catch (e) { }
        return null;
    }

    function setCache(key, data) {
        try {
            sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify(data));
        } catch (e) { }
    }

    async function fetchYTS(endpoint) {
        // Check cache first
        const cacheData = getCache(endpoint);
        if (cacheData) return cacheData;

        console.log(`[BingoAPI] Cache MISS. Starting fetch for: ${endpoint}`);
        
        for (const proxy of PROXIES) {
            for (const mirror of YTS_MIRRORS) {
                try {
                    const targetUrl = mirror + endpoint;
                    const finalUrl = proxy + encodeURIComponent(targetUrl);
                    
                    const res = await fetch(finalUrl);
                    if (res.ok) {
                        const json = await res.json();
                        if (json && json.status === 'ok') {
                            setCache(endpoint, json);
                            return json;
                        }
                    }
                } catch (e) {
                    continue; 
                }
            }
        }
        throw new Error("All proxies and mirrors failed for YTS");
    }

    return {
        // 🎬 Browse Movies
        async browseMovies(params) {
            try {
                const queryParams = new URLSearchParams({
                    limit: params.limit || 20,
                    page: params.page || 1,
                    sort_by: params.sort_by || 'download_count',
                    order_by: 'desc'
                });
                
                if (params.genre && params.genre !== 'all') queryParams.set('genre', params.genre);
                if (params.q) queryParams.set('query_term', params.q);

                const data = await fetchYTS(`list_movies.json?${queryParams.toString()}`);
                const movies = data.data?.movies || [];
                
                return {
                    movies: movies.map(m => ({
                        id: m.id, imdb_code: m.imdb_code, title: m.title, year: m.year, rating: m.rating,
                        genres: m.genres, summary: m.summary, image: m.medium_cover_image, background: m.background_image
                    })),
                    movie_count: data.data?.movie_count || 0
                };
            } catch (e) {
                console.error("[BingoAPI] BrowseMovies Error:", e);
                return { movies: [], movie_count: 0 };
            }
        },

        // 🔍 Search Movies
        async search(query, genre = 'all', sort_by = 'download_count') {
            return this.browseMovies({ q: query, genre, sort_by });
        },

        // 📝 Search Suggestions
        async getSuggestions(query) {
            if (!query) return [];
            try {
                const data = await fetchYTS(`list_movies.json?query_term=${encodeURIComponent(query)}&limit=8&sort_by=download_count`);
                return (data.data?.movies || []).map(m => ({
                    id: m.id, title: m.title, year: m.year, rating: m.rating,
                    image: m.small_cover_image || m.medium_cover_image, type: 'movie'
                }));
            } catch (e) { return []; }
        },

        // ℹ️ Movie Details
        async getMovieDetails(id) {
            // Check cache specifically for details as they are static
            const cacheKey = `details_v2_${id}`;
            const cached = getCache(cacheKey);
            if (cached) return cached;

            try {
                const [detData, suggData] = await Promise.all([
                    fetchYTS(`movie_details.json?movie_id=${id}&with_cast=true`),
                    fetchYTS(`movie_suggestions.json?movie_id=${id}`).catch(() => null)
                ]);

                const m = detData.data?.movie;
                if (!m) return null;

                let similar = (suggData?.data?.movies || []).map(s => ({
                    id: s.id, title: s.title, year: s.year, rating: s.rating, image: s.medium_cover_image
                }));

                let castList = (m.cast || []).map(c => ({ name: c.name, character: c.character_name, image: c.url_small_image }));
                let director = { name: 'Unknown', image: null };

                // TMDb Enrichment (no proxy usually needed)
                try {
                    const tmdbSearch = await fetch(`https://api.themoviedb.org/3/search/movie?api_key=${TMDB_KEY}&query=${encodeURIComponent(m.title)}&year=${m.year}`);
                    const tmdbJson = await tmdbSearch.json();
                    const hit = tmdbJson.results?.[0];
                    if (hit) {
                        const tmdbDet = await fetch(`https://api.themoviedb.org/3/movie/${hit.id}?api_key=${TMDB_KEY}&append_to_response=credits`);
                        const credits = await tmdbDet.json();
                        if (credits.credits) {
                            castList = credits.credits.cast.slice(0, 20).map(c => ({
                                name: c.name, character: c.character, image: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : null
                            }));
                            const dir = credits.credits.crew.find(c => c.job === 'Director');
                            if (dir) director = { name: dir.name, image: dir.profile_path ? `https://image.tmdb.org/t/p/w185${dir.profile_path}` : null };
                        }
                    }
                } catch(e) { }

                const finalData = {
                    id: m.id, imdb_code: m.imdb_code, title: m.title, year: m.year, rating: m.rating,
                    runtime: m.runtime, genres: m.genres, summary: m.description_full || m.summary,
                    yt_trailer_code: m.yt_trailer_code, image: m.large_cover_image || m.medium_cover_image,
                    background: m.background_image, cast: castList, director: director, similar: similar
                };

                setCache(cacheKey, finalData);
                return finalData;
            } catch (e) {
                console.error("[BingoAPI] GetMovieDetails Error:", e);
                return null;
            }
        }
    };
})();

// Global wrapper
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
    } catch (e) {
        console.error("[BingoAPI] global safeFetch Error:", e);
        return null;
    }
};
