// CONFIG: Set your admin email here!
const ADMIN_EMAIL = "elking.ma33@gmail.com"; // <-- Change this to your desired admin email in Supabase

document.addEventListener("DOMContentLoaded", async () => {
    try {
        const { data: { user }, error } = await window.supabase.auth.getUser();

        if (error || !user || user.email !== ADMIN_EMAIL) {
            // Unauthenticated or not the exact admin email
            document.getElementById('loadingState').style.display = 'none';
            document.getElementById('accessDenied').style.display = 'flex';
            return;
        }

        // Access Granted
        document.getElementById('loadingState').style.display = 'none';
        document.getElementById('dashboardContent').style.display = 'block';

        loadDashboardData();

    } catch (err) {
        console.error("Admin Auth Error:", err);
        document.getElementById('loadingState').style.display = 'none';
        document.getElementById('accessDenied').style.display = 'flex';
    }
});

async function loadDashboardData() {
    try {
        // 1. Fetch Aggregated Statistics via Secure RPC
        const { data: stats, error: rpcErr } = await window.supabase.rpc('get_admin_dashboard_stats');
        
        if (!rpcErr && stats) {
            document.getElementById('stat-users').textContent = stats.users.toLocaleString();
            document.getElementById('stat-messages').textContent = stats.messages.toLocaleString();
            document.getElementById('stat-watch-hours').textContent = stats.watch_hours.toLocaleString();
            document.getElementById('stat-downloads').textContent = stats.downloads.toLocaleString();
            
            // Mock Active Online Users structurally as earlier
            const baseOnline = Math.max(1, Math.floor(stats.users * 0.15));
            document.getElementById('stat-online').textContent = baseOnline + Math.floor(Math.random() * 3);
        } else {
            console.error("RPC Error:", rpcErr);
            ['users', 'messages', 'watch-hours', 'downloads', 'online'].forEach(id => {
                document.getElementById('stat-' + id).textContent = '0';
            });
        }

        // 2. Fetch Recent Registrations Table
        const { data: profiles, error: profileErr } = await window.supabase
            .from('profiles')
            .select('*')
            .order('updated_at', { ascending: false })
            .limit(10);
            
        if (!profileErr && profiles) {
            const tbody = document.getElementById('usersTbody');
            tbody.innerHTML = '';
            profiles.forEach(p => {
                const tr = document.createElement('tr');
                const wMins = p.watch_time_minutes || 0;
                const h = Math.floor(wMins / 60);
                const m = wMins % 60;
                const watchStr = h > 0 ? `${h}h ${m}m` : `${m}m`;
                
                tr.innerHTML = `
                    <td>
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <img src="${p.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg'}" style="width: 24px; height: 24px; border-radius: 50%; background: #1e1f23;">
                            ${p.first_name || 'Guest User'}
                        </div>
                    </td>
                    <td style="color: var(--text-dim);">${p.friend_code || 'N/A'}</td>
                    <td>${watchStr}</td>
                `;
                tbody.appendChild(tr);
            });
        }

    } catch (err) {
        console.error("Dashboard Load Error:", err);
    }
}
