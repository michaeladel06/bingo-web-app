import re

with open('public/index.html', 'r', encoding='utf-8') as f:
    idx_content = f.read()

with open('public/search.html', 'r', encoding='utf-8') as f:
    sch_content = f.read()

# EXTRACT FROM INDEX.HTML

# 1. Variables
root_vars = re.search(r'(:root \{.*?\})', idx_content, flags=re.DOTALL).group(1)
dark_theme = re.search(r'(\[data-theme="dark"\] \{.*?\})', idx_content, flags=re.DOTALL).group(1)
light_theme = re.search(r'(\[data-theme="light"\] \{.*?\})', idx_content, flags=re.DOTALL).group(1)

# 2. Sidebar + scrollbar + body + topbar CSS
# We'll just grab the block between /* ===== SCROLLBAR ===== */ and /* ===== MAIN CONTENT ===== */, 
# and also /* ===== TOP BAR (REDESIGN) ===== */ to /* ===== PAGE CONTENT ===== */
css_part1 = re.search(r'(/\* ===== SCROLLBAR ===== \*/.*?)/\* ===== MAIN CONTENT ===== \*/', idx_content, flags=re.DOTALL).group(1)
css_part2 = re.search(r'(\.main \{.*?\})', idx_content, flags=re.DOTALL).group(1)
css_part3 = re.search(r'(/\* ===== TOP BAR \(REDESIGN\) ===== \*/.*?)/\* ===== PAGE CONTENT ===== \*/', idx_content, flags=re.DOTALL).group(1)
css_page_content = ".page-content {\n            flex: 1;\n            overflow-y: auto;\n            padding: 28px;\n        }\n"

# 3. HTML blocks
sidebar_html = re.search(r'(<!-- ===== SIDEBAR ===== -->.*?)</aside>', idx_content, flags=re.DOTALL).group(1) + '</aside>'
topbar_html = re.search(r'(<div class="topbar">.*?</div>\n        </div>)', idx_content, flags=re.DOTALL).group(1)
main_start = '<!-- ===== MAIN ===== -->\n    <div class="main">\n        <!-- Top Bar -->\n        ' + topbar_html + '\n\n        <!-- Page Content -->\n        <div class="page-content" id="pageContent">\n'


# REPLACE IN SEARCH.HTML

# Replace ROOT variables
new_css = root_vars + '\n\n        ' + dark_theme + '\n\n        ' + light_theme + '''\n
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        body {
            font-family: 'Inter', sans-serif;
            background: var(--bg);
            color: var(--text);
            display: flex;
            height: 100vh;
            overflow: hidden;
            transition: background 0.3s, color 0.3s;
        }
'''
new_css += css_part1 + css_part2 + '\n' + css_part3 + css_page_content

# We replace the original CSS root, body and nav styles in search.html
sch_content = re.sub(r':root \{.*?\n        body \{.*?\}', new_css, sch_content, flags=re.DOTALL)
# Also need to remove the "nav {" block from search.html CSS completely
sch_content = re.sub(r'/\* Nav Header \*/.*?/\* Modern Red-Border Search Bar \*/', '/* Modern Red-Border Search Bar */', sch_content, flags=re.DOTALL)

# Add <html lang="en" data-theme="dark">
sch_content = sch_content.replace('<html lang="en">', '<html lang="en" data-theme="dark">')


# Replace HTML body
body_match = re.search(r'<body>\n\n    <nav>.*?</nav>\n\n    <div class="main-container">', sch_content, flags=re.DOTALL)
if body_match:
    sch_content = sch_content[:body_match.start()] + '<body>\n\n    ' + sidebar_html + '\n\n    ' + main_start + '    <div class="main-container">' + sch_content[body_match.end():]

# We need to close the `main` and `page-content` divs before script
script_idx = sch_content.rfind('<script>')
sch_content = sch_content[:script_idx] + '        </div>\n    </div>\n\n    ' + sch_content[script_idx:]

# Also add the toggleSidebar / toggleTheme functions from index.html into the script block
js_funcs = '''
        // ===== SIDEBAR TOGGLE =====
        function toggleSidebar() {
            document.querySelector('.sidebar').classList.toggle('collapsed');
        }

        // ===== THEME =====
        function toggleTheme() {
            const html = document.documentElement;
            const isDark = html.getAttribute('data-theme') === 'dark';
            html.setAttribute('data-theme', isDark ? 'light' : 'dark');
            document.getElementById('theme-label').textContent = isDark ? 'Light Mode' : 'Dark Mode';
        }
'''

# append right after <script>
sch_content = sch_content.replace('<script>', '<script>\n' + js_funcs)

with open('public/search.html', 'w', encoding='utf-8') as f:
    f.write(sch_content)

print("done")
