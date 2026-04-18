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
        // 1. Fetch Total Users (Profiles)
        const { data: profiles, error: profileErr } = await window.supabase
            .from('profiles')
            .select('*');

        if (!profileErr && profiles) {
            document.getElementById('stat-users').textContent = profiles.length;
            
            // Populate Recent Users Table
            const tbody = document.getElementById('usersTbody');
            const recentProfiles = profiles.slice(-10).reverse(); // Just show last 10
            
            recentProfiles.forEach(p => {
                const tr = document.createElement('tr');
                const wCount = p.watchlist ? p.watchlist.length : 0;
                tr.innerHTML = `
                    <td>
                        <div style="display: flex; align-items: center; gap: 10px;">
                            <img src="${p.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg'}" style="width: 24px; height: 24px; border-radius: 50%; background: #1e1f23;">
                            ${p.first_name || 'Guest User'}
                        </div>
                    </td>
                    <td style="color: var(--text-dim);">${p.friend_code || 'N/A'}</td>
                    <td>${wCount} saved</td>
                `;
                tbody.appendChild(tr);
            });
        }

        // 2. Fetch Messages Sent
        const { count: msgCount, error: msgErr } = await window.supabase
            .from('chat_messages')
            .select('*', { count: 'exact', head: true });
            
        if (!msgErr) {
            document.getElementById('stat-messages').textContent = msgCount || 0;
        }

        // 3. Mock Active Online Users (For Realtime it requires Presence Channels, here we simulate based on math)
        // If 0 users, show 0. If N users, show a dynamic subset.
        if (profiles && profiles.length > 0) {
            const baseOnline = Math.max(1, Math.floor(profiles.length * 0.15));
            document.getElementById('stat-online').textContent = baseOnline + Math.floor(Math.random() * 3);
        } else {
            document.getElementById('stat-online').textContent = '0';
        }

        // 4. Real App Downloads Counter
        const { data: statsData, error: statsErr } = await window.supabase
            .from('app_statistics')
            .select('downloads')
            .eq('id', 1)
            .single();
            
        if (!statsErr && statsData) {
            document.getElementById('stat-downloads').textContent = statsData.downloads.toLocaleString();
        } else {
            document.getElementById('stat-downloads').textContent = '0';
        }

    } catch (err) {
        console.error("Dashboard Load Error:", err);
    }
}
