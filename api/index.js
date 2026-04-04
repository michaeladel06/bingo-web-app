const express = require('express')
const axios = require('axios')
const cors = require('cors')
const path = require('path')

const app = express()
app.use(cors())
app.use(express.static(path.join(__dirname, '../public')))

// 🏠 Explicit Home Route for Vercel/Render
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../public', 'index.html'));
});

// 🚀 Simple In-memory Cache for API
const apiCache = new Map();
const CACHE_TTL = 3600 * 1000; // 1 hour

// 🛠️ Axial helper for API with mirror fallback and real User-Agent
const apiFetch = async (endpoint) => {
    const now = Date.now();

    // Check Cache
    if (apiCache.has(endpoint)) {
        const entry = apiCache.get(endpoint);
        if (now - entry.timestamp < CACHE_TTL) {
            console.log(`[Cache] HIT: ${endpoint}`);
            return entry.res;
        }
        apiCache.delete(endpoint);
    }

    const mirrors = [
        'https://movies-api.accel.li/api/v2/',
        'https://yts.mx/api/v2/',
        'https://yts.pm/api/v2/',
        'https://yts.lt/api/v2/',
        'https://yts.re/api/v2/',
        'https://yts.unblocked.lol/api/v2/',
        'https://yts.unblockninja.com/api/v2/'
    ];

    let lastError;
    for (const mirror of mirrors) {
        try {
            console.log(`[API] Trying mirror: ${mirror}${endpoint}`);
            const res = await axios.get(`${mirror}${endpoint}`, {
                timeout: 10000,
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                }
            });
            if (res.data && res.data.status !== 'error') {
                // Save to Cache
                apiCache.set(endpoint, { timestamp: Date.now(), res });
                return res;
            }
        } catch (err) {
            lastError = err;
            console.warn(`[API] Mirror ${mirror} failed: ${err.message}`);
        }
    }
    throw lastError || new Error("All mirrors failed");
}

// 🎬 browse movies by genre / sort
app.get('/browse', async (req, res) => {
    const { genre = 'all', sort_by = 'download_count', page = 1, limit = 20 } = req.query

    try {
        const genreList = genre.split(',').filter(g => g && g !== 'all');
        
        let movies = [];
        let totalCount = 0;

        if (genreList.length > 1) {
            // 🚀 PARALLEL FETCHING: Get results for each genre to ensure visibility
            const results = await Promise.all(genreList.slice(0, 3).map(async (g) => {
                const p = new URLSearchParams({ limit: 40, page, sort_by, genre: g, order_by: 'desc' });
                try {
                   const r = await apiFetch(`list_movies.json?${p.toString()}`);
                   return r.data?.data?.movies || [];
                } catch(e) { return []; }
            }));
            
            // Merge & Deduplicate
            const seen = new Set();
            movies = [];
            results.flat().forEach(m => {
                if (!m || !m.id || seen.has(m.id)) return;
                seen.add(m.id);
                movies.push(m);
            });
            totalCount = movies.length;
        } else {
            // Single Genre or All
            const g = genreList[0] || 'all';
            const params = new URLSearchParams({ limit, page, sort_by, order_by: 'desc' });
            if (g !== 'all') params.set('genre', g);

            const response = await apiFetch(`list_movies.json?${params.toString()}`);
            movies = response.data?.data?.movies || [];
            totalCount = response.data?.data?.movie_count || 0;
        }

        const result = movies.slice(0, limit).map(movie => ({
            id: movie.id,
            imdb_code: movie.imdb_code,
            title: movie.title,
            year: movie.year,
            rating: movie.rating,
            genres: movie.genres,
            summary: movie.summary,
            image: movie.medium_cover_image,
            background: movie.background_image
        }))

        res.json({ 
            movies: result, 
            movie_count: totalCount, 
            page: Number(page), 
            limit: Number(limit) 
        })

    } catch (err) {
        console.error('Browse error:', err.message)
        res.status(500).json({ error: 'error fetching movies' })
    }
})

// 🔍 search movies
app.get('/search', async (req, res) => {
    const { q, genre, sort_by } = req.query;
    if (!q) return res.status(400).json({ error: 'Missing search query' });

    try {
        const order_by = (sort_by === 'title') ? 'asc' : 'desc';
        const params = new URLSearchParams({
            query_term: q,
            sort_by: sort_by || 'download_count',
            order_by: order_by,
            limit: 40
        });
        if (genre && genre !== 'all') params.set('genre', genre);

        const response = await apiFetch(`list_movies.json?${params.toString()}`);
        const movies = response.data?.data?.movies || []

        const result = movies.map(movie => ({
            id: movie.id,
            imdb_code: movie.imdb_code,
            title: movie.title,
            year: movie.year,
            rating: movie.rating,
            genres: movie.genres,
            summary: movie.summary,
            image: movie.medium_cover_image,
            background: movie.background_image
        }))

        res.json(result)

    } catch (err) {
        console.error('Search error:', err.message)
        res.status(500).json({ error: 'error fetching movies' })
    }
})

// 📝 Suggestions API
app.get('/suggestions', async (req, res) => {
    const q = req.query.q
    if (!q) return res.json([])

    try {
        const response = await apiFetch(`list_movies.json?query_term=${encodeURIComponent(q)}&limit=8&sort_by=download_count`)
        const movies = response.data.data.movies || []

        res.json(movies.map(m => ({
            id: m.id,
            title: m.title,
            year: m.year,
            rating: m.rating,
            image: m.small_cover_image || m.medium_cover_image
        })))
    } catch (err) {
        res.status(500).json([])
    }
})

// ℹ️ get movie details (including cast/synopsis)
app.get('/details', async (req, res) => {
    const id = req.query.id
    if (!id) return res.status(400).json({ error: 'Missing movie ID' })

    try {
        const [detRes, suggRes] = await Promise.all([
            apiFetch(`movie_details.json?movie_id=${id}&with_cast=true`),
            apiFetch(`movie_suggestions.json?movie_id=${id}`).catch(() => null)
        ]);

        const movie = detRes.data.data.movie;
        if (!movie) return res.status(404).json({ error: 'Movie not found' });

        let similarMovies = [];
        if (suggRes && suggRes.data?.data?.movies) {
            similarMovies = suggRes.data.data.movies.map(m => ({
                id: m.id, title: m.title, year: m.year, rating: m.rating, image: m.medium_cover_image
            }));
        }

        // 🚀 ENRICH SIMILAR: If we have less than 8, supplement with genre-based results (randomized for variety)
        if (similarMovies.length < 8 && movie.genres && movie.genres.length > 0) {
            try {
                const randomGenre = movie.genres[0];
                const randomPage = Math.floor(Math.random() * 8) + 1; // Variety
                const enrichmentRes = await apiFetch(`list_movies.json?genre=${encodeURIComponent(randomGenre)}&limit=20&page=${randomPage}&sort_by=seeds`);
                const enrichmentList = enrichmentRes.data?.data?.movies || [];
                
                enrichmentList.forEach(m => {
                    if (similarMovies.length < 8 && m.id !== movie.id && !similarMovies.some(s => s.id === m.id)) {
                        similarMovies.push({
                            id: m.id, title: m.title, year: m.year, rating: m.rating, image: m.medium_cover_image
                        });
                    }
                });
            } catch (e) {
                console.warn('[Server] Enrichment failed:', e.message);
            }
        }

        let directorData = { name: movie.director || 'Director Unknown', image: null };
        let castList = (movie.cast || []).map(c => ({
            name: c.name,
            character: c.character_name,
            image: c.url_small_image
        }));

        // 🚀 SAFE ENRICHMENT: Fetch full cast + director from TMDb
        const tmdbKey = '0009fc071d648f0bdda45873071814bb';
        const imdbId = (movie.imdb_code || '').startsWith('tt') ? movie.imdb_code : null;

        try {
            let tmdbCredits = null;

            // Stage 1: Direct lookup by IMDb ID
            if (imdbId) {
                try {
                    const r = await axios.get(
                        `https://api.themoviedb.org/3/movie/${imdbId}?api_key=${tmdbKey}&append_to_response=credits`,
                        { timeout: 4000 }
                    );
                    if (r.data?.credits) tmdbCredits = r.data.credits;
                } catch (e) {
                    console.warn('[TMDb] Direct IMDb lookup failed, trying title search...');
                }
            }

            // Stage 2: Fallback — search by title + year
            if (!tmdbCredits && movie.title) {
                try {
                    const searchRes = await axios.get(
                        `https://api.themoviedb.org/3/search/movie?api_key=${tmdbKey}&query=${encodeURIComponent(movie.title)}&year=${movie.year || ''}&language=en-US`,
                        { timeout: 4000 }
                    );
                    const hit = (searchRes.data?.results || [])[0];
                    if (hit?.id) {
                        const detRes = await axios.get(
                            `https://api.themoviedb.org/3/movie/${hit.id}?api_key=${tmdbKey}&append_to_response=credits`,
                            { timeout: 4000 }
                        );
                        if (detRes.data?.credits) tmdbCredits = detRes.data.credits;
                    }
                } catch (e) {
                    console.warn('[TMDb] Title search also failed:', e.message);
                }
            }

            // Apply credits if we got any
            if (tmdbCredits) {
                const fullCast = (tmdbCredits.cast || [])
                    .sort((a, b) => (a.order || 0) - (b.order || 0))
                    .slice(0, 35)
                    .map(c => ({
                        name: c.name,
                        character: c.character,
                        image: c.profile_path ? `https://image.tmdb.org/t/p/w185${c.profile_path}` : null
                    }));
                if (fullCast.length > 0) castList = fullCast;

                const dir = (tmdbCredits.crew || []).find(c => c.job === 'Director');
                if (dir) {
                    directorData.name = dir.name;
                    if (dir.profile_path) directorData.image = `https://image.tmdb.org/t/p/w185${dir.profile_path}`;
                }
            }
        } catch (err) {
            console.warn('[TMDb] Enrichment fully failed, using YTS fallback');
        }

        const result = {
            id: movie.id,
            imdb_code: movie.imdb_code,
            title: movie.title,
            year: movie.year,
            rating: movie.rating,
            runtime: movie.runtime,
            genres: movie.genres,
            summary: movie.description_full || movie.summary,
            yt_trailer_code: movie.yt_trailer_code,
            image: movie.large_cover_image || movie.medium_cover_image,
            background: movie.background_image,
            cast: castList,
            director: directorData,
            similar: similarMovies
        }

        res.json(result)

    } catch (err) {
        console.error('Details error:', err.message)
        res.status(500).json({ error: 'error fetching details' })
    }
})

// Listen for global handle errors
process.on('uncaughtException', (err) => {
    console.error('UNCAUGHT EXCEPTION:', err)
})

const PORT = process.env.PORT || 3000;

if (require.main === module) {
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`Server listening on port ${PORT}`);
    });
}

// 📤 Export for Vercel
module.exports = app;

