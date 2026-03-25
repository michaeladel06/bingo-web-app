const express = require('express')
const axios = require('axios')
const cors = require('cors')
const WebTorrent = require('webtorrent')
const path = require('path')
const ysub = require('yifysubtitles')
const fs = require('fs')
const os = require('os')

const app = express()
app.use(cors())
app.use(express.static(path.join(__dirname, '../public')))

const client = new WebTorrent()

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
        'https://yts.mx/api/v2/',
        'https://yts.lt/api/v2/',
        'https://yts.rs/api/v2/',
        'https://yts.am/api/v2/'
    ];

    let lastError;
    for (const mirror of mirrors) {
        try {
            console.log(`[API] Trying mirror: ${mirror}${endpoint}`);
            const res = await axios.get(`${mirror}${endpoint}`, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                },
                timeout: 5000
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

const TRACKERS = [
    'wss://tracker.openwebtorrent.com',
    'wss://tracker.btorrent.xyz',
    'wss://tracker.fastcast.nz',
    'wss://relay.webtorrent.info',
    'wss://tracker.webtorrent.dev',
    'wss://tracker.files.fm:7073/announce',
    'udp://tracker.opentrackr.org:1337/announce',
    'udp://open.tracker.cl:1337/announce',
    'udp://tracker.openbittorrent.com:6969/announce',
    'http://tracker.openbittorrent.com:80/announce',
    'udp://exodus.desync.com:6969/announce',
    'udp://tracker.torrent.eu.org:451/announce',
    'udp://tracker.bitsearch.to:1337/announce',
    'udp://tracker.cyberia.is:6969/announce',
    'udp://tracker.dler.org:6969/announce'
].map(tr => `&tr=${encodeURIComponent(tr)}`).join('')

// 🎬 browse movies by genre / sort
app.get('/browse', async (req, res) => {
    const { genre = 'all', sort_by = 'download_count', page = 1, limit = 20 } = req.query

    try {
        const params = new URLSearchParams({
            limit,
            page,
            sort_by,
            order_by: 'desc',
            minimum_rating: 0
        })
        if (genre && genre !== 'all') params.set('genre', genre)

        const response = await apiFetch(`list_movies.json?${params.toString()}`)

        const movies = response.data.data.movies || []
        const movie_count = response.data.data.movie_count || 0

        const result = movies.map(movie => ({
            id: movie.id,
            imdb_code: movie.imdb_code,
            title: movie.title,
            year: movie.year,
            rating: movie.rating,
            genres: movie.genres,
            summary: movie.summary,
            image: movie.medium_cover_image,
            background: movie.background_image,
            torrents: (movie.torrents || [])
                .filter(t => t.quality?.toLowerCase() !== '3d')
                .map(t => ({
                    quality: t.quality,
                    size: t.size,
                    hash: t.hash,
                    magnet: `magnet:?xt=urn:btih:${t.hash}${TRACKERS}`
                }))
        }))

        res.json({ movies: result, movie_count, page: Number(page), limit: Number(limit) })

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
        const movies = response.data.data.movies || []

        const result = movies.map(movie => ({
            id: movie.id,
            imdb_code: movie.imdb_code,
            title: movie.title,
            year: movie.year,
            rating: movie.rating,
            genres: movie.genres,
            summary: movie.summary,
            image: movie.medium_cover_image,
            background: movie.background_image,
            torrents: (movie.torrents || [])
                .filter(t => t.quality?.toLowerCase() !== '3d')
                .map(t => ({
                    quality: t.quality,
                    size: t.size,
                    hash: t.hash,
                    magnet: `magnet:?xt=urn:btih:${t.hash}${TRACKERS}`
                }))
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
        const response = await apiFetch(`movie_details.json?movie_id=${id}&with_cast=true`)

        const movie = response.data.data.movie
        if (!movie) return res.status(404).json({ error: 'Movie not found' })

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
            cast: (movie.cast || []).map(c => ({
                name: c.name,
                character: c.character_name,
                image: c.url_small_image
            })),
            torrents: (movie.torrents || [])
                .filter(t => t.quality?.toLowerCase() !== '3d')
                .map(t => ({
                    quality: t.quality,
                    size: t.size,
                    hash: t.hash,
                    magnet: `magnet:?xt=urn:btih:${t.hash}${TRACKERS}`
                }))
        }

        res.json(result)

    } catch (err) {
        console.error('Details error:', err.message)
        res.status(500).json({ error: 'error fetching details' })
    }
})

// 📝 get subtitles API
app.get('/subtitle', async (req, res) => {
    const { id, title, lang, imdb_code } = req.query;
    res.setHeader('Content-Type', 'text/vtt');

    const languageNames = {
        'en': 'English',
        'es': 'Spanish',
        'fr': 'French',
        'de': 'German',
        'ar': 'Arabic'
    };

    const lang3Map = {
        'en': 'eng',
        'es': 'spa',
        'fr': 'fre',
        'de': 'ger',
        'ar': 'ara'
    };

    const langLabel = languageNames[lang] || lang || 'English';
    const lang3 = lang3Map[lang] || 'eng';
    const targetImdb = imdb_code || id;

    const mockVttError = (msg) => `WEBVTT

1
00:00:00.000 --> 00:00:05.000
<c.colorE5E5E5>[Error]</c> ${msg}

2
00:00:05.500 --> 00:00:10.000
<c.colorE5E5E5>Movie:</c> ${title || targetImdb || 'Unknown'}

3
00:00:10.500 --> 00:50:00.000
<c.colorE5E5E5>Note: Subtitles failed to download or parse.</c>
`;

    if (!targetImdb) return res.send(mockVttError("No IMDB code provided for subtitles."));

    try {
        console.log(`[Subtitles] Requesting ${langLabel} subs for ${targetImdb}...`);

        const numericImdb = targetImdb.replace('tt', '');

        // 1. Search OpenSubtitles API
        const searchUrl = `https://rest.opensubtitles.org/search/imdbid-${numericImdb}/sublanguageid-${lang3}`;
        const searchRes = await axios.get(searchUrl, {
            headers: { 'User-Agent': 'OSTestUserAgentTemp' },
            timeout: 8000
        });

        if (!Math.round(searchRes.data?.length)) {
            console.log(`[Subtitles] No ${langLabel} subtitles found for ${targetImdb}.`);
            return res.send(mockVttError(`No ${langLabel} subtitles available for this movie.`));
        }

        // 2. Extract first download link
        const downloadLink = searchRes.data[0].SubDownloadLink;
        console.log(`[Subtitles] Download link found, retrieving...`);

        // 3. Download and Gunzip the .gz file directly from memory stream
        const subData = await axios.get(downloadLink, { responseType: 'arraybuffer', timeout: 8000 });
        const zlib = require('zlib');
        let srtContent;
        try {
            srtContent = zlib.gunzipSync(subData.data).toString('utf8');
        } catch (zlibErr) {
            throw new Error("Failed to decompress the subtitle file.");
        }

        // 4. Convert SRT to VTT format suitable for Video.js
        console.log(`[Subtitles] Downloaded smoothly. Converting to VTT...`);
        const vttContent = 'WEBVTT\n\n' + srtContent
            .replace(/\{\\([ib])\}/g, '<$1>')
            .replace(/\{\\\/([ib])\}/g, '</$1>')
            .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');

        return res.send(vttContent);

    } catch (err) {
        console.error(`[Subtitles] Error fetching subs:`, err.message);
        return res.send(mockVttError(`Failed to download subtitles API! (${err.message})`));
    }
});

// 🎬 stream movie
app.get('/stream', (req, res) => {
    const { magnet, hash } = req.query
    if (!magnet && !hash) return res.status(400).send('No magnet or hash provided')

    const identifier = hash || magnet
    console.log(`--- Stream Request for ${identifier.substring(0, 10)}... ---`)

    let torrent = client.get(identifier)

    const startStreaming = (torrent) => {
        const file = torrent.files.find(file => {
            const name = file.name.toLowerCase()
            return name.endsWith('.mp4') || name.endsWith('.mkv') || name.endsWith('.avi') || name.endsWith('.webm')
        })

        if (!file) {
            console.error('No playable file found in torrent.')
            return res.status(404).send('No playable file found 😢')
        }

        console.log(`Ready to stream: ${file.name} (${(file.length / (1024 * 1024)).toFixed(2)} MB)`)
        console.log(`Initial connections: ${torrent.numPeers} peers`)

        // Prioritize downloading this specific file's pieces
        file.select()

        // Set up an interval to log peer connections while streaming
        const peerLogging = setInterval(() => {
            if (torrent && !torrent.destroyed) {
                console.log(`[${identifier.substring(0, 6)}] Connected peers: ${torrent.numPeers} | Download speed: ${(torrent.downloadSpeed / 1024 / 1024).toFixed(2)} MB/s`)
            } else {
                clearInterval(peerLogging)
            }
        }, 5000)

        const range = req.headers.range
        if (!range) {
            res.writeHead(200, {
                'Content-Type': 'video/mp4',
                'Content-Length': file.length,
                'Accept-Ranges': 'bytes'
            })
            const stream = file.createReadStream()
            stream.pipe(res)

            res.on('close', () => {
                console.log('Stream request closed.')
                clearInterval(peerLogging)
                stream.destroy()
            })
            return
        }

        const parts = range.replace(/bytes=/, "").split("-")
        const start = parseInt(parts[0], 10)
        const end = parts[1] ? parseInt(parts[1], 10) : file.length - 1
        const chunksize = (end - start) + 1

        res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${file.length}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': chunksize,
            'Content-Type': 'video/mp4'
        })

        const stream = file.createReadStream({ start, end })
        stream.pipe(res)

        res.on('close', () => {
            console.log('Range stream closed.')
            clearInterval(peerLogging)
            stream.destroy()
        })

        stream.on('error', (err) => {
            console.error('Stream error:', err)
            clearInterval(peerLogging)
            res.end()
        })
    }

    if (!torrent) {
        console.log('Adding torrent to client...')
        try {
            const cachePath = path.join(os.tmpdir(), 'cinestream-cache');
            client.add(magnet || `magnet:?xt=urn:btih:${hash}${TRACKERS}`, { path: cachePath }, (t) => {
                console.log('Torrent ready and caching to disk.')
                startStreaming(t)
            })
        } catch (err) {
            console.error('Error adding torrent:', err)
            res.status(500).send('Failed to add torrent')
        }
    } else {
        if (torrent.ready) {
            startStreaming(torrent)
        } else {
            console.log('Torrent exists, waiting for metadata...')
            torrent.once('ready', () => startStreaming(torrent))
        }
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

