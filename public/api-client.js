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

// Mobile UI Injector (Logo + Bottom Nav)
document.addEventListener("DOMContentLoaded", () => {
    if (window.innerWidth > 768) return;

    // 1. Inject Top Bar Logo (only on browse/listing pages)
    const isDetailPage = window.location.pathname.includes('movie.html') || window.location.pathname.includes('series.html');
    const topBarLeft = document.querySelector('.topbar-left');
    if (topBarLeft && !document.querySelector('.topbar-logo') && !isDetailPage) {
        const logo = document.createElement('div');
        logo.className = 'topbar-logo';
        logo.textContent = 'B';
        logo.onclick = () => window.location.href = 'index.html';
        topBarLeft.appendChild(logo);
    }

    // 2. Inject Bottom Navigation
    if (document.querySelector('.bottom-nav')) return;
    const nav = document.createElement('div');
    nav.className = 'bottom-nav';
    
    const items = [
        { id: 'nav-browse', label: 'Home', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m16.2 7.8-2 5.6-5.6 2 2-5.6 5.6-2z"/></svg>', href: 'index.html' },
        { id: 'nav-movies', label: 'Movies', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19.82 2H4.18C2.97 2 2 2.97 2 4.18v15.64C2 21.03 2.97 22 4.18 22h15.64c1.21 0 2.18-.97 2.18-2.18V4.18C22 2.97 21.03 2 19.82 2z"/><path d="M7 2v20"/><path d="M17 2v20"/><path d="M2 7h5"/><path d="M2 17h5"/><path d="M17 17h5"/><path d="M17 7h5"/><path d="M7 12h10"/></svg>', href: 'movie_browse.html' },
        { id: 'nav-series', label: 'Series', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="15" x="2" y="7" rx="2" ry="2"/><path d="m17 2-5 5-5-5"/></svg>', href: 'series_browse.html' },
        { id: 'nav-watchlist', label: 'Watchlist', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 12H3"/><path d="M16 6H3"/><path d="M16 18H3"/><path d="M18 9v6"/><path d="M21 12h-6"/></svg>', href: 'watchlist.html' },
        { id: 'nav-settings', label: 'Profile', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>', href: 'settings.html' }
    ];

    const currentPath = window.location.pathname;
    nav.innerHTML = items.map(item => {
        const isActive = currentPath.endsWith(item.href) || (item.href === 'index.html' && (currentPath === '/' || currentPath === '' || currentPath.endsWith('index.html')));
        return `
            <a href="${item.href}" class="bottom-nav-item ${isActive ? 'active' : ''}">
                ${item.icon}
                <span>${item.label}</span>
            </a>
        `;
    }).join('');

    document.body.appendChild(nav);
});

