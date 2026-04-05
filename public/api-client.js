window.safeFetch = async (endpoint, options = {}) => {
    const API = window.location.protocol === "file:" || window.location.origin === "null"
        ? "http://localhost:3000"
        : window.location.origin;
    try {
        const response = await fetch(`${API}/${endpoint}`, options);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
    } catch (err) {
        if (err.name === 'AbortError') return null;
        console.error(`Fetch error [${endpoint}]:`, err.message);
        return null;
    }
};
