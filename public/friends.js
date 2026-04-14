/**
 * Friends and Profile Manager
 * Handles:
 * - Fetching/displaying friends in sidebar
 * - Searching/Adding friends
 * - Updating profile photo
 */

const FriendsManager = {
    user: null,
    profile: null,
    friends: [],

    async init() {
        const { data: { user } } = await window.supabase.auth.getUser();
        if (!user) return;
        this.user = user;

        // Fetch profile
        await this.loadProfile();
        // Fetch friends
        await this.loadFriends();

        // Initial UI updates
        this.updateUserUI();
        this.renderFriendsSidebar();
    },

    async loadProfile() {
        if (this.user.id.startsWith('guest_')) {
            this.profile = {
                id: this.user.id,
                first_name: this.user.user_metadata?.full_name || 'Guest',
                avatar_url: this.user.user_metadata?.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Guest',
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
            const { data: newProfile, error: insError } = await window.supabase
                .from('profiles')
                .insert({ id: this.user.id, first_name: this.user.email.split('@')[0] })
                .select()
                .single();
            if (newProfile) this.profile = newProfile;
        }
    },

    async loadFriends() {
        if (this.user.id.startsWith('guest_')) return;

        // Simple: Fetch all users you are "friends" with
        const { data, error } = await window.supabase
            .from('friendships')
            .select('friend_id, profiles!friendships_friend_id_fkey(*)')
            .eq('user_id', this.user.id);

        if (data) {
            this.friends = data.map(f => f.profiles);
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
                    <img src="${friend.avatar_url || 'https://ui-avatars.com/api/?name=' + (friend.first_name || 'U')}" class="friends-avatar" alt="">
                    <span class="friends-user-name">${friend.first_name || 'User'}</span>
                    <span class="status-dot"></span>
                </div>
            `).join('');
        }

        html += `
            <button class="nav-item add-friend-nav-item" onclick="openAddFriendModal()">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                </svg>
                <span class="nav-label">Add Friend</span>
            </button>
        `;

        list.innerHTML = html;
    },

    async searchUsers(query) {
        if (!query || query.length < 2) return [];
        const { data, error } = await window.supabase
            .from('profiles')
            .select('*')
            .ilike('first_name', `%${query}%`)
            .neq('id', this.user.id)
            .limit(5);

        return data || [];
    },

    async addFriend(friendId) {
        const { error } = await window.supabase
            .from('friendships')
            .insert({
                user_id: this.user.id,
                friend_id: friendId,
                status: 'accepted' // For simplicity in this version
            });

        if (!error) {
            await this.loadFriends();
            this.renderFriendsSidebar();
            return true;
        }
        return false;
    },

    async updateAvatar(url) {
        const { error } = await window.supabase
            .from('profiles')
            .update({ avatar_url: url })
            .eq('id', this.user.id);

        if (!error) {
            this.profile.avatar_url = url;
            this.updateUserUI();
            return true;
        }
        return false;
    }
};

// Global Helpers for UI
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
            <img src="${user.avatar_url || 'https://ui-avatars.com/api/?name=' + user.first_name}" class="result-avatar">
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
        btn.innerText = 'Adding...';
        btn.classList.add('loading');
    }
    const success = await FriendsManager.addFriend(id);
    if (success && btn) {
        btn.innerText = 'Added';
        btn.classList.remove('loading');
        btn.classList.add('added');
        setTimeout(() => closeAddFriendModal(), 1000);
    }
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
    // For now, just a placeholder or link to their watchlist if desired
    console.log("Viewing profile for:", id);
};

// Auto Init
document.addEventListener('DOMContentLoaded', () => {
    // Inject Modals into body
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

    // Bootstrap
    if (window.supabase) {
        FriendsManager.init();
    }
});
