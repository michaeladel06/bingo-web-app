/**
 * Friends and Profile Manager
 * Handles:
 * - Fetching/displaying friends in sidebar
 * - Searching/Adding friends (Friend Requests)
 * - Notifications for pending requests
 * - Updating profile photo
 */

const FriendsManager = {
    user: null,
    profile: null,
    friends: [],
    pendingRequests: [],
    allFriendships: [], // local cache of all relationships for the current user

    async init() {
        console.log("FriendsManager: Initializing...");
        if (!window.supabase) return;

        try {
            const { data: { user } } = await window.supabase.auth.getUser();
            if (!user) {
                this.renderLoginPrompt();
                return;
            }
            this.user = user;

            // Load from cache first for instant speed
            this.loadFromCache();

            await this.loadProfile();
            await this.refreshData();

            this.updateUserUI();
            this.renderFriendsSidebar();
            this.setupNotificationsUI();
            this.renderNotifications();
            console.log("FriendsManager: Initialization complete.");
        } catch (err) {
            console.error("FriendsManager: Init failed:", err);
        }
    },

    loadFromCache() {
        try {
            const cachedProfile = localStorage.getItem(`bingo_profile_${this.user.id}`);
            if (cachedProfile) {
                this.profile = JSON.parse(cachedProfile);
                this.updateUserUI();
            }

            const cachedFriends = localStorage.getItem(`bingo_friends_${this.user.id}`);
            if (cachedFriends) {
                this.friends = JSON.parse(cachedFriends);
                this.renderFriendsSidebar();
            }

            const cachedReqs = localStorage.getItem(`bingo_requests_${this.user.id}`);
            if (cachedReqs) {
                this.pendingRequests = JSON.parse(cachedReqs);
                this.renderNotifications();
            }
        } catch (e) {
            console.warn("Cache load failed:", e);
        }
    },

    async refreshData() {
        await Promise.all([
            this.loadFriends(),
            this.loadRequests(),
            this.loadAllFriendships()
        ]);
        // Update caches
        localStorage.setItem(`bingo_friends_${this.user.id}`, JSON.stringify(this.friends));
        localStorage.setItem(`bingo_requests_${this.user.id}`, JSON.stringify(this.pendingRequests));
    },

    async loadProfile() {
        if (this.user.id.startsWith('guest_')) {
            this.profile = { id: this.user.id, first_name: 'Guest', avatar_url: `https://api.dicebear.com/7.x/bottts-neutral/svg?seed=${this.user.id}` };
            return;
        }

        const { data } = await window.supabase
            .from('profiles')
            .select('*')
            .eq('id', this.user.id)
            .maybeSingle();

        if (data) {
            this.profile = data;
            localStorage.setItem(`bingo_profile_${this.user.id}`, JSON.stringify(this.profile));
            this.updateUserUI();
        }
    },

    async loadAllFriendships() {
        // Fetch ALL relationships involving me to know who is a friend, pending, etc.
        const { data } = await window.supabase
            .from('friendships')
            .select('*')
            .or(`user_id.eq.${this.user.id},friend_id.eq.${this.user.id}`);
        
        if (data) this.allFriendships = data;
    },

    async loadFriends() {
        const { data } = await window.supabase
            .from('friendships')
            .select(`
                id, user_id, friend_id, status,
                user:profiles!friendships_user_id_fkey(*),
                friend:profiles!friendships_friend_id_fkey(*)
            `)
            .or(`user_id.eq.${this.user.id},friend_id.eq.${this.user.id}`)
            .eq('status', 'accepted');

        if (data) {
            this.friends = data.map(f => f.user_id === this.user.id ? f.friend : f.user).filter(Boolean);
        }
    },

    async loadRequests() {
        const { data } = await window.supabase
            .from('friendships')
            .select(`id, user_id, friend_id, status, profiles!friendships_user_id_fkey(*)`)
            .eq('friend_id', this.user.id)
            .eq('status', 'pending');

        if (data) this.pendingRequests = data;
    },

    updateUserUI() {
        const avatarImgs = document.querySelectorAll('.user-avatar-top');
        const avatarUrl = this.profile?.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Default';
        avatarImgs.forEach(img => img.src = avatarUrl);
    },

    renderFriendsSidebar() {
        const list = document.getElementById('friendsList');
        if (!list) return;

        let html = '';
        if (this.friends.length === 0) {
            html += `<div class="empty-friends-msg" style="padding: 10px; font-size: 0.8rem; color: var(--text-muted); text-align: center;">No friends yet. Add some to watch together!</div>`;
        } else {
            html += this.friends.map(friend => `
                <div class="friends-user" onclick="viewFriendProfile('${friend.id}')">
                    <img src="${friend.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=' + friend.id}" class="friends-avatar">
                    <span class="friends-user-name">${friend.first_name || 'User'}</span>
                    <span class="status-dot"></span>
                </div>
            `).join('');
        }

        html += `
            <button class="nav-item add-friend-nav-item" onclick="openAddFriendModal(); event.stopPropagation();" style="margin-top: 12px; border: 1px dashed var(--border); background: transparent; justify-content: center; width: calc(100% - 10px); margin-left: 5px; border-radius: 12px;">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                <span class="nav-label" style="margin-left: 8px; font-weight: 700;">Add Friend</span>
            </button>
        `;
        list.innerHTML = html;
    },

    renderLoginPrompt() {
        const list = document.getElementById('friendsList');
        if (!list) return;
        list.innerHTML = `<div style="padding: 15px; text-align: center;"><p style="font-size: 0.75rem; color: var(--text-muted); margin-bottom: 10px;">Sign in to see friends</p><button onclick="window.location.href='signin.html'" class="btn-primary" style="padding: 8px 16px; font-size: 0.8rem; border-radius: 8px; width: 100%;">Sign In</button></div>`;
    },

    setupNotificationsUI() {
        const notifBtn = document.querySelector('.notif-btn');
        if (!notifBtn || document.getElementById('notifDropdown')) return;

        const dropdown = document.createElement('div');
        dropdown.id = 'notifDropdown';
        dropdown.className = 'notif-dropdown';
        dropdown.innerHTML = `<div class="notif-header"><span class="notif-title">Notifications</span></div><div class="notif-list" id="notifList"><div class="notif-empty">No new notifications</div></div>`;
        const wrapper = document.createElement('div');
        wrapper.className = 'notif-btn-wrapper';
        notifBtn.parentNode.insertBefore(wrapper, notifBtn);
        wrapper.appendChild(notifBtn);
        wrapper.appendChild(dropdown);

        notifBtn.onclick = (e) => { e.stopPropagation(); dropdown.classList.toggle('active'); };
        document.addEventListener('click', () => dropdown.classList.remove('active'));
        dropdown.onclick = (e) => e.stopPropagation();
    },

    renderNotifications() {
        const list = document.getElementById('notifList');
        const dot = document.querySelector('.notif-dot');
        if (!list) return;

        if (this.pendingRequests.length === 0) {
            list.innerHTML = '<div class="notif-empty">No new notifications</div>';
            if (dot) dot.classList.remove('active');
        } else {
            if (dot) dot.classList.add('active');
            list.innerHTML = this.pendingRequests.map(req => {
                const sender = req.profiles;
                if (!sender) return '';
                return `
                    <div class="notif-item">
                        <img src="${sender.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=' + sender.id}" class="notif-avatar">
                        <div class="notif-info">
                            <div class="notif-text"><strong>${sender.first_name || 'Someone'}</strong> sent you a friend request.</div>
                            <div class="notif-actions">
                                <button class="notif-btn-mini notif-btn-accept" onclick="handleAcceptFriend('${req.id}')">Accept</button>
                                <button class="notif-btn-mini notif-btn-deny" onclick="handleDenyFriend('${req.id}')">Decline</button>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
        }
    },

    async searchUsers(query) {
        if (!query || query.length < 2 || !this.user) return [];
        const { data } = await window.supabase.from('profiles').select('*').ilike('first_name', `%${query}%`).neq('id', this.user.id).limit(5);
        return data || [];
    },

    getFriendshipStatus(otherUserId) {
        const f = this.allFriendships.find(f => f.user_id === otherUserId || f.friend_id === otherUserId);
        if (!f) return null;
        if (f.status === 'accepted') return 'friend';
        if (f.status === 'pending') {
            return f.user_id === this.user.id ? 'sent' : 'received';
        }
        return null;
    },

    async addFriend(friendId) {
        if (!this.user) return { error: 'Please sign in.' };
        try {
            const { error: insertError } = await window.supabase.from('friendships').insert({ user_id: this.user.id, friend_id: friendId, status: 'pending' });
            if (insertError) throw insertError;
            await this.refreshData();
            return { success: true };
        } catch (err) {
            return { error: err.message || err };
        }
    },

    async respondToRequest(requestId, accept) {
        try {
            if (accept) {
                const { error } = await window.supabase.from('friendships').update({ status: 'accepted' }).eq('id', requestId);
                if (error) throw error;
            } else {
                const { error } = await window.supabase.from('friendships').delete().eq('id', requestId);
                if (error) throw error;
            }
            await this.refreshData();
            this.renderFriendsSidebar();
            this.renderNotifications();
            return true;
        } catch (err) {
            return false;
        }
    }
};

// Global Helpers
window.openAddFriendModal = () => {
    const modal = document.getElementById('addFriendModal');
    if (modal) {
        modal.style.display = 'flex';
        modal.querySelector('.friend-search-input')?.focus();
    }
};

window.closeAddFriendModal = () => {
    const modal = document.getElementById('addFriendModal');
    if (modal) modal.style.display = 'none';
};

window.handleUserSearch = async (e) => {
    const query = e.target.value;
    const resultsCont = document.getElementById('friendSearchResults');
    if (!resultsCont || query.length < 2) { if(resultsCont) resultsCont.innerHTML=''; return; }

    resultsCont.innerHTML = '<div style="padding:10px; text-align:center; color:var(--text-dim);">Searching...</div>';
    const users = await FriendsManager.searchUsers(query);
    
    if (users.length === 0) {
        resultsCont.innerHTML = '<div style="padding:10px; text-align:center; color:var(--text-dim);">No users found.</div>';
        return;
    }

    resultsCont.innerHTML = users.map(user => {
        const status = FriendsManager.getFriendshipStatus(user.id);
        let btnHtml = '';
        
        if (status === 'friend') {
            btnHtml = `<button class="add-btn" style="background:#444; pointer-events:none;">Friend</button>`;
        } else if (status === 'sent') {
            btnHtml = `<button class="add-btn" style="background:var(--border); pointer-events:none; color:var(--text-dim);">Requested</button>`;
        } else if (status === 'received') {
            btnHtml = `<button class="add-btn" onclick="openNotifications()">Respond</button>`;
        } else {
            btnHtml = `<button class="add-btn" id="btn-add-${user.id}" onclick="handleAddFriend('${user.id}')">Add</button>`;
        }

        return `
            <div class="user-result-item">
                <img src="${user.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=' + user.id}" class="result-avatar">
                <div class="result-info"><div class="result-name">${user.first_name || 'User'}</div></div>
                ${btnHtml}
            </div>
        `;
    }).join('');
};

window.handleAddFriend = async (id) => {
    const btn = document.getElementById(`btn-add-${id}`);
    if (btn) { btn.innerText = 'Requesting...'; btn.disabled = true; }
    const { success, error } = await FriendsManager.addFriend(id);
    if (success) {
        if (btn) { btn.innerText = 'Sent'; btn.style.background = '#10b981'; }
        setTimeout(() => closeAddFriendModal(), 1200);
    } else {
        if (btn) { btn.innerText = 'Add'; btn.disabled = false; }
        alert(error?.message || error || "Failed.");
    }
};

window.handleAcceptFriend = async (id) => { await FriendsManager.respondToRequest(id, true); };
window.handleDenyFriend = async (id) => { await FriendsManager.respondToRequest(id, false); };
window.openNotifications = () => { document.querySelector('.notif-btn')?.click(); closeAddFriendModal(); };
window.viewFriendProfile = (id) => console.log("Profile:", id);

// Auto Init
(function() {
    function init() {
        if (document.getElementById('addFriendModal')) return;
        const modalsHTML = `<div class="modal-overlay" id="addFriendModal"><div class="modal-content"><button class="modal-close" onclick="closeAddFriendModal()"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg></button><div class="modal-title">Add Friends</div><div class="modal-subtitle">Find people you know and browse together.</div><div class="friend-search-input-wrap"><input type="text" class="friend-search-input" placeholder="Search by name..." oninput="handleUserSearch(event)"></div><div class="search-results-list" id="friendSearchResults"></div></div></div>`;
        document.body.insertAdjacentHTML('beforeend', modalsHTML);
        if (window.supabase) FriendsManager.init();
        else {
            let attempts = 0;
            const check = setInterval(() => {
                if (++attempts > 50) clearInterval(check);
                if (window.supabase) { clearInterval(check); FriendsManager.init(); }
            }, 100);
        }
    }
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();
