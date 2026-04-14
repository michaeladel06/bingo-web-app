const fs = require('fs');
const path = require('path');

const sharedCssPath = path.join('public', 'shared.css');
let sharedCss = fs.readFileSync(sharedCssPath, 'utf8');

if (!sharedCss.includes('@media (max-width: 768px)')) {
  sharedCss += `\n/* =========================================================\n   MOBILE RESPONSIVENESS (< 768px)\n   ========================================================= */\n@media (max-width: 768px) {\n  .main {\n    margin-left: 0 !important;\n  }\n  \n  html.init-collapsed .main,\n  .sidebar.collapsed + .main {\n    margin-left: 0 !important;\n  }\n  \n  .unified-top-bar {\n    padding: 16px 20px;\n  }\n  \n  .topbar-center {\n    margin: 0 12px;\n  }\n\n  .search-bar-wrap input {\n    padding: 10px 16px 10px 42px;\n    font-size: 0.9rem;\n  }\n\n  .user-avatar-top {\n    width: 32px;\n    height: 32px;\n  }\n\n  .sidebar {\n    width: 280px !important;\n    transform: translateX(-100%);\n    box-shadow: 0 0 50px rgba(0,0,0,0.8);\n    transition: transform 0.4s cubic-bezier(0.165, 0.84, 0.44, 1);\n  }\n\n  .sidebar.mobile-open {\n    transform: translateX(0);\n  }\n\n  .sidebar .logo-text,\n  .sidebar .nav-label,\n  .sidebar .nav-section-label,\n  .sidebar .friends-user-name {\n    display: inline-block !important;\n  }\n\n  .sidebar .nav-item {\n    justify-content: flex-start !important;\n    padding: 10px 16px !important;\n  }\n\n  .sidebar .friends-user {\n    justify-content: flex-start !important;\n    padding: 8px 12px !important;\n  }\n\n  .sidebar .friends-avatar {\n    width: 28px !important;\n    height: 28px !important;\n  }\n\n  .sidebar .empty-friends-msg,\n  .sidebar .add-friend-nav-item .nav-label,\n  .sidebar .logout-btn .nav-label {\n    display: block !important;\n  }\n\n  .sidebar .add-friend-btn {\n    display: flex !important;\n  }\n\n  .mobile-overlay {\n    display: block;\n  }\n\n  .modal-content {\n    padding: 24px;\n    width: 90vw;\n  }\n}\n\n.mobile-overlay {\n  display: none;\n  position: fixed;\n  inset: 0;\n  background: rgba(0,0,0,0.6);\n  z-index: 999;\n  backdrop-filter: blur(4px);\n  -webkit-backdrop-filter: blur(4px);\n  animation: fadeIn 0.3s ease;\n}\n`;
  fs.writeFileSync(sharedCssPath, sharedCss, 'utf8');
  console.log('Appended mobile CSS to shared.css');
}

const indexCssPath = path.join('public', 'index.css');
if (fs.existsSync(indexCssPath)) {
  let indexCss = fs.readFileSync(indexCssPath, 'utf8');
  if (!indexCss.includes('@media (max-width: 768px)')) {
    indexCss += `\n/* Mobile Hero & Grid */\n@media (max-width: 768px) {\n  .hero {\n    height: 380px;\n    border-radius: 20px;\n  }\n  .hero-content {\n    max-width: 90%;\n    padding: 24px 20px;\n  }\n  .hero-title {\n    font-size: 2rem;\n  }\n  .hero-subtitle {\n    font-size: 0.9rem;\n  }\n  .hero-watch-btn {\n    padding: 10px 24px;\n    font-size: 0.95rem;\n  }\n  .hero-thumbs {\n    display: none;\n  }\n  .movie-grid {\n    grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));\n    gap: 16px;\n  }\n  .card-title {\n    font-size: 0.8rem;\n  }\n  .card-meta {\n    font-size: 0.75rem;\n    flex-direction: column;\n    align-items: flex-start;\n    gap: 4px;\n  }\n  .page-content {\n    padding: 0 16px 24px;\n  }\n}\n`;
    fs.writeFileSync(indexCssPath, indexCss, 'utf8');
    console.log('Appended mobile CSS to index.css');
  }
}

const apiClientPath = path.join('public', 'api-client.js');
let apiClient = fs.readFileSync(apiClientPath, 'utf8');
if (!apiClient.includes('mobile-overlay')) {
  apiClient += `\n// Mobile Sidebar Overlay Injector\ndocument.addEventListener("DOMContentLoaded", () => {\n  if (!document.querySelector('.mobile-overlay')) {\n    const overlay = document.createElement('div');\n    overlay.className = 'mobile-overlay';\n    overlay.onclick = () => {\n      const sb = document.querySelector('.sidebar');\n      if(sb) sb.classList.remove('mobile-open');\n      document.body.style.overflow = '';\n    };\n    document.body.appendChild(overlay);\n  }\n});\n`;
  fs.writeFileSync(apiClientPath, apiClient, 'utf8');
  console.log('Appended overlay logic to api-client.js');
}

const jsFiles = fs.readdirSync('public').filter(f => f.endsWith('.js') && f !== 'api-client.js' && f !== 'adshield.js' && f !== 'friends.js' && f !== 'supabase-config.js');
for (const file of jsFiles) {
  const fp = path.join('public', file);
  let content = fs.readFileSync(fp, 'utf8');
  if (content.includes('function toggleSidebar(')) {
    const newFunc = `function toggleSidebar() {
  const sidebar = document.querySelector(".sidebar");
  const main = document.querySelector(".main");
  if (window.innerWidth <= 768) {
    sidebar.classList.toggle("mobile-open");
    document.body.style.overflow = sidebar.classList.contains("mobile-open") ? "hidden" : "";
  } else {
    const isCollapsed = sidebar.classList.toggle("collapsed");
    localStorage.setItem("sidebarCollapsed", isCollapsed);
    if (main) {
      main.style.marginLeft = isCollapsed ? "84px" : "260px";
    }
  }
}`;
    // very rudimentary replacement for toggleSidebar, assuming typical structure generated previously
    content = content.replace(/function toggleSidebar\(\) \{[\s\S]*?\}\n/m, newFunc + '\n');
    fs.writeFileSync(fp, content, 'utf8');
    console.log('Updated toggleSidebar in ' + file);
  }
}
