// ===== CONFIG & STATE =====
const API = "http://localhost:3000"; // Local proxy
const TVMAZE_API = "https://api.tvmaze.com";
let tvPage = 0;
let isTvLoading = false;
let selectedGenre = "All";
let sortBy = "rating"; // defaulted to Top Rated
const genres = ["All", "Action", "Adventure", "Anime", "Comedy", "Crime", "Documentary", "Drama", "Family", "Fantasy", "Horror", "Medical", "Music", "Mystery", "Romance", "Sci-Fi", "Sports", "Supernatural", "Thriller", "War", "Western"];

// Persistence & Helper logic
function toggleSidebar() {
    const sidebar = document.querySelector(".sidebar");
    const isCollapsed = sidebar.classList.toggle("collapsed");
    localStorage.setItem("sidebarCollapsed", isCollapsed);
}

window.toggleDropdown = (id) => {
    const contents = document.querySelectorAll(".dropdown-content");
    contents.forEach(c => {
        if (c.id !== id) c.classList.remove("open");
    });
    document.getElementById(id).classList.toggle("open");
};

// Close dropdowns on outside click
window.onclick = (e) => {
    if (!e.target.closest(".dropdown-wrap")) {
        document.querySelectorAll(".dropdown-content").forEach(c => c.classList.remove("open"));
    }
};

function toggleTheme() {
  const html = document.documentElement;
  const isDark = html.getAttribute("data-theme") === "dark";
  const newTheme = isDark ? "light" : "dark";
  html.setAttribute("data-theme", newTheme);
  localStorage.setItem("theme", newTheme);

  const label = document.getElementById("theme-label");
  if (label) label.textContent = isDark ? "Light Mode" : "Dark Mode";

  const track = document.getElementById("theme-track");
  if (track) track.classList.toggle("active", newTheme === "light");
}

// ===== SAFE FETCH =====
async function safeFetch(endpoint, options = {}) {
  try {
    const response = await fetch(`${API}/${endpoint}`, {
      ...options,
      headers: { ...options.headers, 'X-Requested-With': 'XMLHttpRequest' }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    console.error(`Fetch error [${endpoint}]:`, error);
    return null;
  }
}

// ===== INIT =====
document.addEventListener("DOMContentLoaded", () => {
  // Restore Sidebar State
  if (localStorage.getItem("sidebarCollapsed") === "true") {
    document.querySelector(".sidebar").classList.add("collapsed");
  }
  document.documentElement.classList.remove("init-collapsed");

    // Restore Theme State
    const savedTheme = localStorage.getItem("theme") || "dark";
    document.documentElement.setAttribute("data-theme", savedTheme);
    const themeLabel = document.getElementById("theme-label");
    if (themeLabel) themeLabel.textContent = savedTheme === "dark" ? "Dark Mode" : "Light Mode";

    // Initial Sidebar Links Correction
    const mType = new URLSearchParams(window.location.search).get('type') || 'tv';
    if (document.getElementById('nav-movies')) document.getElementById('nav-movies').classList.remove('active');
    if (document.getElementById('nav-tvshows')) document.getElementById('nav-tvshows').classList.add('active');

    // Re-enable transitions after initial state is applied
    setTimeout(() => {
        document.body.classList.remove("preload");
    }, 100);

    // Render Genres in dropdown
    renderGenreChips();

    // Initial Load
    loadTvShows(true);
    
    // Infinite scroll
    const container = document.querySelector(".main");
    container.onscroll = () => {
        if (container.scrollTop + container.clientHeight >= container.scrollHeight - 800) {
            if (!isTvLoading) loadTvShows(false);
        }
    };
});

function renderGenreChips() {
    const container = document.getElementById("genreChips");
    if (!container) return;
    container.innerHTML = genres.map(g => `
        <button class="dropdown-item ${selectedGenre === g ? 'active' : ''}" onclick="selectGenre('${g}')">${g}</button>
    `).join("");
}

window.selectGenre = (genre) => {
    selectedGenre = genre;
    document.getElementById("activeGenreLabel").textContent = genre === "All" ? "All Categories" : genre;
    document.getElementById("genreDropdown").classList.remove("open");
    renderGenreChips();
    loadTvShows(true);
};

window.selectSort = (s, label) => {
    sortBy = s;
    document.getElementById("activeSortLabel").textContent = label;
    document.getElementById("sortDropdown").classList.remove("open");
    
    // Update active state in sort dropdown
    const items = document.querySelectorAll("#sortDropdown .dropdown-item");
    items.forEach(item => {
        item.classList.toggle("active", item.getAttribute("data-sort") === s);
    });
    
    loadTvShows(true);
};

async function loadTvShows(reset = false) {
    if (isTvLoading) return;
    isTvLoading = true;
    
    if (reset) {
        tvPage = 0;
        document.getElementById("movieGrid").innerHTML = "";
    }

    try {
        // Since TVMaze doesn't support server-side genre filtering on the main list,
        // we'll fetch pages and filter locally to provide a fast experience.
        const response = await fetch(`${TVMAZE_API}/shows?page=${tvPage}`);
        if (!response.ok) throw new Error("Failed to fetch");
        let data = await response.json();
        
        if (data && data.length > 0) {
            // Apply genre filter if not "All"
            if (selectedGenre !== "All") {
                data = data.filter(show => show.genres && show.genres.includes(selectedGenre));
            }

            // Apply sort logic
            if (sortBy === "rating") {
                data.sort((a, b) => (b.rating.average || 0) - (a.rating.average || 0));
            } else if (sortBy === "year") {
                data.sort((a, b) => {
                    const yearA = a.premiered ? parseInt(a.premiered.split("-")[0]) : 0;
                    const yearB = b.premiered ? parseInt(b.premiered.split("-")[0]) : 0;
                    return yearB - yearA;
                });
            }

            // If we filtered out too many shows and the grid is empty, auto-load next page
            if (data.length < 5 && selectedGenre !== "All" && tvPage < 20) {
                renderTvGrid(data);
                tvPage++;
                isTvLoading = false;
                return loadTvShows(false);
            }

            renderTvGrid(data);
            tvPage++;
        }
    } catch (e) {
        console.error("TV Load Error:", e);
    } finally {
        isTvLoading = false;
    }
}

function renderTvGrid(shows) {
    const grid = document.getElementById("movieGrid");
    
    shows.forEach(show => {
        const card = document.createElement("div");
        card.className = "movie-card";
        card.onclick = () => window.location.href = `movie.html?id=${show.externals.imdb || show.id}&type=tv`;
        
        const rating = show.rating.average || "N/A";
        const year = show.premiered ? show.premiered.split("-")[0] : "N/A";
        const image = show.image ? show.image.medium : 'https://via.placeholder.com/210x295?text=No+Image';
        const network = show.network ? show.network.name : (show.webChannel ? show.webChannel.name : "N/A");
        const status = show.status === "Running" ? "Ongoing" : "Ended";
        const language = show.language || "English";

        card.innerHTML = `
            <div class="poster-wrap">
                <img src="${image}" alt="${show.name}" title="${show.name}" loading="lazy" onerror="this.src='https://placehold.co/300x450/1e1f23/888?text=No+Poster'">
                <div class="card-play-overlay">
                    <div class="play-circle">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>
                    </div>
                </div>
            </div>
            <div class="card-info">
                <div class="card-title">${show.name}</div>
                <div class="card-meta" style="flex-wrap: wrap; gap: 4px;">
                    <div style="width: 100%; display: flex; justify-content: space-between; margin-bottom: 4px;">
                        <span style="color: var(--primary); font-weight: 700; font-size: 0.75rem;">${network}</span>
                        <span style="font-size: 0.75rem;">${year}</span>
                    </div>
                    <div style="width: 100%; display: flex; justify-content: space-between; align-items: center;">
                        <span style="font-size: 0.75rem; color: var(--text-dim);">${status} • ${language}</span>
                        <span class="meta-rating">IMDb ${rating}</span>
                    </div>
                </div>
            </div>
        `;
        grid.appendChild(card);
    });
}

// Global search handles redirect to search.html
function doSearch() {
  const q = document.getElementById("searchInput").value.trim();
  if (q) window.location.href = `search.html?q=${encodeURIComponent(q)}`;
}
