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

    async init() {
        if (!window.supabase) return;
        const { data: { user } } = await window.supabase.auth.getUser();
        if (!user) return;
        this.user = user;

        // Fetch profile
        await this.loadProfile();
        // Fetch friends and requests
        await Promise.all([
            this.loadFriends(),
            this.loadRequests()
        ]);

        // Initial UI updates
        this.updateUserUI();
        this.renderFriendsSidebar();
        this.setupNotificationsUI();
        this.renderNotifications();
    },

    async loadProfile() {
        if (this.user.id.startsWith('guest_')) {
            this.profile = {
                id: this.user.id,
                first_name: this.user.user_metadata?.full_name || 'Guest',
                avatar_url: this.user.user_metadata?.avatar_url || `https://api.dicebear.com/7.x/bottts-neutral/svg?seed=${this.user.id}`,
                is_guest: true
            };
            return;
        }

        const { data, error } = await window.supabase
            .from('profiles')
            .select('*')
            .eq('id', this.user.id)
            .maybeSingle();

        if (data) {
            this.profile = data;
        } else {
            // Create profile if missing
            const { data: newProfile } = await window.supabase
                .from('profiles')
                .insert({ id: this.user.id, first_name: this.user.email.split('@')[0] })
                .select()
                .single();
            if (newProfile) this.profile = newProfile;
        }
    },

    async loadFriends() {
        if (this.user.id.startsWith('guest_')) return;

        // Fetch accepted friendships (where I am either user_id or friend_id)
        const { data, error } = await window.supabase
            .from('friendships')
            .select(`
                id,
                user_id,
                friend_id,
                status,
                user:profiles!friendships_user_id_fkey(*),
                friend:profiles!friendships_friend_id_fkey(*)
            `)
            .or(`user_id.eq.${this.user.id},friend_id.eq.${this.user.id}`)
            .eq('status', 'accepted');

        if (data) {
            this.friends = data.map(f => {
                // Return the other person's profile
                return f.user_id === this.user.id ? f.friend : f.user;
            });
        }
    },

    async loadRequests() {
        if (this.user.id.startsWith('guest_')) return;

        // Fetch pending requests SENT TO ME
        const { data, error } = await window.supabase
            .from('friendships')
            .select(`
                id,
                user_id,
                friend_id,
                status,
                profiles!friendships_user_id_fkey(*)
            `)
            .eq('friend_id', this.user.id)
            .eq('status', 'pending');

        if (data) {
            this.pendingRequests = data;
        }
    },

    updateUserUI() {
        const avatarImgs = document.querySelectorAll('.user-avatar-top');
        const avatarUrl = this.profile?.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Default';

        avatarImgs.forEach(img => {
            img.src = avatarUrl;
            img.onclick = () => window.location.href = 'settings.html';
        });
    },

    renderFriendsSidebar() {
        const list = document.getElementById('friendsList');
        if (!list) return;

        let html = '';

        if (this.friends.length === 0) {
            html += `
                <div class="empty-friends-msg">
                    No friends yet.<br>Add some to watch together!
                </div>
            `;
        } else {
            html += this.friends.map(friend => `
                <div class="friends-user" onclick="viewFriendProfile('${friend.id}')">
                    <img src="${friend.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=' + friend.id}" class="friends-avatar" alt="">
                    <span class="friends-user-name">${friend.first_name || 'User'}</span>
                    <span class="status-dot"></span>
                </div>
            `).join('');
        }

        html += `
            <button class="nav-item add-friend-nav-item" onclick="openAddFriendModal()" style="margin-top: 8px;">
                <div style="width:24px; display:flex; justify-content:center;">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                    </svg>
                </div>
                <span class="nav-label">Add Friend</span>
            </button>
        `;

        list.innerHTML = html;
    },

    setupNotificationsUI() {
        const notifBtn = document.querySelector('.notif-btn');
        if (!notifBtn || document.getElementById('notifDropdown')) return;

        // Create dropdown
        const dropdown = document.createElement('div');
        dropdown.id = 'notifDropdown';
        dropdown.className = 'notif-dropdown';
        dropdown.innerHTML = `
            <div class="notif-header">
                <span class="notif-title">Notifications</span>
            </div>
            <div class="notif-list" id="notifList">
                <div class="notif-empty">No new notifications</div>
            </div>
        `;

        // Wrap button for positioning
        const wrapper = document.createElement('div');
        wrapper.className = 'notif-btn-wrapper';
        notifBtn.parentNode.insertBefore(wrapper, notifBtn);
        wrapper.appendChild(notifBtn);
        wrapper.appendChild(dropdown);

        // Toggle logic
        notifBtn.onclick = (e) => {
            e.stopPropagation();
            dropdown.classList.toggle('active');
        };

        document.addEventListener('click', () => {
            dropdown.classList.remove('active');
        });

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
                return `
                    <div class="notif-item">
                        <img src="${sender.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=' + sender.id}" class="notif-avatar">
                        <div class="notif-info">
                            <div class="notif-text"><strong>${sender.first_name}</strong> sent you a friend request.</div>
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
        if (!query || query.length < 2) return [];
        const { data } = await window.supabase
            .from('profiles')
            .select('*')
            .ilike('first_name', `%${query}%`)
            .neq('id', this.user.id)
            .limit(5);

        return data || [];
    },

    async addFriend(friendId) {
        // First check if a request already exists
        const { data: existing } = await window.supabase
            .from('friendships')
            .select('*')
            .or(`and(user_id.eq.${this.user.id},friend_id.eq.${friendId}),and(user_id.eq.${friendId},friend_id.eq.${this.user.id})`)
            .maybeSingle();

        if (existing) {
            return { error: 'Request already exists or you are already friends.' };
        }

        const { error } = await window.supabase
            .from('friendships')
            .insert({
                user_id: this.user.id,
                friend_id: friendId,
                status: 'pending'
            });

        return { success: !error, error };
    },

    async respondToRequest(requestId, accept) {
        if (accept) {
            const { error } = await window.supabase
                .from('friendships')
                .update({ status: 'accepted' })
                .eq('id', requestId);
            if (error) return false;
        } else {
            const { error } = await window.supabase
                .from('friendships')
                .delete()
                .eq('id', requestId);
            if (error) return false;
        }

        // Reload data
        await Promise.all([
            this.loadFriends(),
            this.loadRequests()
        ]);
        this.renderFriendsSidebar();
        this.renderNotifications();
        return true;
    }
};

// Global Helpers
window.openAddFriendModal = () => {
    const modal = document.getElementById('addFriendModal');
    if (modal) modal.style.display = 'flex';
};

window.closeAddFriendModal = () => {
    const modal = document.getElementById('addFriendModal');
    if (modal) modal.style.display = 'none';
};

window.handleUserSearch = async (e) => {
    const query = e.target.value;
    const resultsCont = document.getElementById('friendSearchResults');
    if (!resultsCont) return;

    if (query.length < 2) {
        resultsCont.innerHTML = '';
        return;
    }

    const users = await FriendsManager.searchUsers(query);
    resultsCont.innerHTML = users.map(user => `
        <div class="user-result-item">
            <img src="${user.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=' + user.id}" class="result-avatar">
            <div class="result-info">
                <div class="result-name">${user.first_name}</div>
            </div>
            <button class="add-btn" id="btn-add-${user.id}" onclick="handleAddFriend('${user.id}')">Add</button>
        </div>
    `).join('');
};

window.handleAddFriend = async (id) => {
    const btn = document.getElementById(`btn-add-${id}`);
    if (btn) {
        btn.innerText = 'Requesting...';
        btn.classList.add('loading');
    }
    const { success, error } = await FriendsManager.addFriend(id);
    if (success) {
        if (btn) {
            btn.innerText = 'Sent';
            btn.classList.remove('loading');
            btn.classList.add('added');
        }
        setTimeout(() => closeAddFriendModal(), 1000);
    } else {
        if (btn) {
            btn.innerText = 'Add';
            btn.classList.remove('loading');
        }
        alert(error?.message || error || "Failed to send request.");
    }
};

window.handleAcceptFriend = async (requestId) => {
    await FriendsManager.respondToRequest(requestId, true);
};

window.handleDenyFriend = async (requestId) => {
    await FriendsManager.respondToRequest(requestId, false);
};

window.expandFriends = () => {
    const list = document.getElementById('friendsList');
    if (list) {
        list.style.maxHeight = '100%';
        list.style.overflowY = 'auto';
    }
    const btn = document.getElementById('loadMoreFriendsBtn');
    if (btn) btn.style.display = 'none';
};

window.viewFriendProfile = (id) => {
    console.log("Viewing profile for:", id);
};

// Auto Init
document.addEventListener('DOMContentLoaded', () => {
    const modalsHTML = `
        <div class="modal-overlay" id="addFriendModal">
            <div class="modal-content">
                <button class="modal-close" onclick="closeAddFriendModal()">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
                </button>
                <div class="modal-title">Add Friends</div>
                <div class="modal-subtitle">Find people you know and browse together.</div>
                <div class="friend-search-input-wrap">
                    <input type="text" class="friend-search-input" placeholder="Search by name..." oninput="handleUserSearch(event)">
                </div>
                <div class="search-results-list" id="friendSearchResults"></div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalsHTML);

    if (window.supabase) {
        FriendsManager.init();
    }
});
