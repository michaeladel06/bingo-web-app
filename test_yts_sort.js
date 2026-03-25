const axios = require('axios');

async function testFetch() {
    const q = 'Spider-Man';
    const sort_by = 'rating';
    const order_by = 'desc';
    
    try {
        const url = `https://yts.mx/api/v2/list_movies.json?query_term=${encodeURIComponent(q)}&sort_by=${sort_by}&order_by=${order_by}&limit=10`;
        console.log('Fetching:', url);
        const res = await axios.get(url);
        const movies = (res.data && res.data.data && res.data.data.movies) || [];
        
        console.log('--- Results ---');
        movies.forEach(m => {
            console.log(`${m.title} | ${m.rating}`);
        });
    } catch (e) {
        console.error('Error:', e.message);
    }
}

testFetch();
