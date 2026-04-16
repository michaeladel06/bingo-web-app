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
        console.log("FriendsManager: Initializing...");
        if (!window.supabase) {
            console.error("FriendsManager: Supabase not found on window.");
            return;
        }

        try {
            const { data: { user } } = await window.supabase.auth.getUser();
            if (!user) {
                console.log("FriendsManager: No active user session.");
                this.renderLoginPrompt();
                return;
            }
            this.user = user;
            console.log("FriendsManager: User found:", user.id);

            // Fetch profile
            await this.loadProfile();
            // Fetch friends and requests
            await Promise.all([
                this.loadFriends(),
                this.loadRequests()
            ]).catch(err => console.error("FriendsManager: Error loading relationships:", err));

            // Initial UI updates
            this.updateUserUI();
            this.renderFriendsSidebar();
            this.setupNotificationsUI();
            this.renderNotifications();
            console.log("FriendsManager: Initialization complete.");
        } catch (err) {
            console.error("FriendsManager: Init failed:", err);
        }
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
            console.log("FriendsManager: Creating new profile for", this.user.id);
            const { data: newProfile } = await window.supabase
                .from('profiles')
                .insert({ id: this.user.id, first_name: (this.user.email || 'user').split('@')[0] })
                .select()
                .single();
            if (newProfile) this.profile = newProfile;
        }
    },

    async loadFriends() {
        if (this.user.id.startsWith('guest_')) return;

        console.log("FriendsManager: Loading friends...");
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

        if (error) console.error("FriendsManager: Error fetching friends:", error);
        if (data) {
            this.friends = data.map(f => {
                return f.user_id === this.user.id ? f.friend : f.user;
            }).filter(p => p !== null);
            console.log("FriendsManager: Friends loaded:", this.friends.length);
        }
    },

    async loadRequests() {
        if (this.user.id.startsWith('guest_')) return;

        console.log("FriendsManager: Loading incoming requests...");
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

        if (error) console.error("FriendsManager: Error fetching requests:", error);
        if (data) {
            this.pendingRequests = data;
            console.log("FriendsManager: Requests loaded:", this.pendingRequests.length);
        }
    },

    updateUserUI() {
        const avatarImgs = document.querySelectorAll('.user-avatar-top');
        const avatarUrl = this.profile?.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Default';

        avatarImgs.forEach(img => {
            img.src = avatarUrl;
        });
    },

    renderFriendsSidebar() {
        const list = document.getElementById('friendsList');
        if (!list) return;

        let html = '';

        if (this.friends.length === 0) {
            html += `
                <div class="empty-friends-msg" style="padding: 10px; font-size: 0.8rem; color: var(--text-muted); text-align: center;">
                    No friends yet. Add some to watch together!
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
            <button class="nav-item add-friend-nav-item" onclick="openAddFriendModal(); event.stopPropagation();" style="margin-top: 12px; border: 1px dashed var(--border); background: transparent; justify-content: center; width: calc(100% - 10px); margin-left: 5px; border-radius: 12px;">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                </svg>
                <span class="nav-label" style="margin-left: 8px; font-weight: 700;">Add Friend</span>
            </button>
        `;

        list.innerHTML = html;
        console.log("FriendsManager: Sidebar rendered.");
    },

    renderLoginPrompt() {
        const list = document.getElementById('friendsList');
        if (!list) return;
        list.innerHTML = `
            <div style="padding: 15px; text-align: center;">
                <p style="font-size: 0.75rem; color: var(--text-muted); margin-bottom: 10px;">Sign in to see friends</p>
                <button onclick="window.location.href='signin.html'" class="btn-primary" style="padding: 8px 16px; font-size: 0.8rem; border-radius: 8px; width: 100%;">Sign In</button>
            </div>
        `;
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
        
        // Use standard profile search
        const { data, error } = await window.supabase
            .from('profiles')
            .select('*')
            .ilike('first_name', `%${query}%`)
            .neq('id', this.user.id)
            .limit(5);

        if (error) console.error("Search error:", error);
        return data || [];
    },

    async addFriend(friendId) {
        if (!this.user) return { error: 'Please sign in to add friends.' };

        try {
            console.log("FriendsManager: Checking for existing friendship between", this.user.id, "and", friendId);
            const { data: existing, error: checkError } = await window.supabase
                .from('friendships')
                .select('*')
                .or(`and(user_id.eq.${this.user.id},friend_id.eq.${friendId}),and(user_id.eq.${friendId},friend_id.eq.${this.user.id})`)
                .maybeSingle();

            if (checkError) {
                console.error("Check error:", checkError);
                // Fallback to simpler check if nested AND fails in some environments
                const { data: simpleCheck } = await window.supabase
                    .from('friendships')
                    .select('*')
                    .or(`user_id.eq.${this.user.id},friend_id.eq.${this.user.id}`)
                    .limit(50);
                
                const alreadyExists = simpleCheck?.some(f => 
                    (f.user_id === this.user.id && f.friend_id === friendId) || 
                    (f.user_id === friendId && f.friend_id === this.user.id)
                );
                if (alreadyExists) return { error: 'Request already exists or you are already friends.' };
            } else if (existing) {
                return { error: 'Request already exists or you are already friends.' };
            }

            console.log("FriendsManager: Sending request to", friendId);
            const { error: insertError } = await window.supabase
                .from('friendships')
                .insert({
                    user_id: this.user.id,
                    friend_id: friendId,
                    status: 'pending'
                });

            if (insertError) throw insertError;
            return { success: true };
        } catch (err) {
            console.error("Add Friend Error:", err);
            return { error: err.message || err };
        }
    },

    async respondToRequest(requestId, accept) {
        try {
            if (accept) {
                const { error } = await window.supabase
                    .from('friendships')
                    .update({ status: 'accepted' })
                    .eq('id', requestId);
                if (error) throw error;
            } else {
                const { error } = await window.supabase
                    .from('friendships')
                    .delete()
                    .eq('id', requestId);
                if (error) throw error;
            }

            // Reload data
            await Promise.all([
                this.loadFriends(),
                this.loadRequests()
            ]);
            this.renderFriendsSidebar();
            this.renderNotifications();
            return true;
        } catch (err) {
            console.error("Respond Error:", err);
            return false;
        }
    }
};

// Global Helpers (Attached early)
window.openAddFriendModal = () => {
    console.log("Opening Add Friend Modal...");
    const modal = document.getElementById('addFriendModal');
    if (modal) {
        modal.style.display = 'flex';
        modal.classList.add('active');
        const input = modal.querySelector('.friend-search-input');
        if (input) input.focus();
    } else {
        console.error("Modal element 'addFriendModal' not found.");
    }
};

window.closeAddFriendModal = () => {
    const modal = document.getElementById('addFriendModal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('active');
    }
};

window.handleUserSearch = async (e) => {
    const query = e.target.value;
    const resultsCont = document.getElementById('friendSearchResults');
    if (!resultsCont) return;

    if (query.length < 2) {
        resultsCont.innerHTML = '';
        return;
    }

    resultsCont.innerHTML = '<div style="padding: 10px; text-align: center; color: var(--text-dim);">Searching...</div>';
    
    const users = await FriendsManager.searchUsers(query);
    if (users.length === 0) {
        resultsCont.innerHTML = '<div style="padding: 10px; text-align: center; color: var(--text-dim);">No users found.</div>';
        return;
    }

    resultsCont.innerHTML = users.map(user => `
        <div class="user-result-item">
            <img src="${user.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=' + user.id}" class="result-avatar">
            <div class="result-info">
                <div class="result-name">${user.first_name || 'User'}</div>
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
        btn.disabled = true;
    }
    const { success, error } = await FriendsManager.addFriend(id);
    if (success) {
        if (btn) {
            btn.innerText = 'Sent';
            btn.classList.remove('loading');
            btn.classList.add('added');
            btn.style.background = '#10b981';
        }
        setTimeout(() => closeAddFriendModal(), 1200);
    } else {
        if (btn) {
            btn.innerText = 'Add';
            btn.classList.remove('loading');
            btn.disabled = false;
        }
        alert(error?.message || error || "Failed to send request.");
    }
};

window.handleAcceptFriend = async (requestId) => {
    const success = await FriendsManager.respondToRequest(requestId, true);
    if (!success) alert("Failed to accept request.");
};

window.handleDenyFriend = async (requestId) => {
    const success = await FriendsManager.respondToRequest(requestId, false);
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
    // Optional: could open a profile modal or direct to a page
    console.log("Viewing profile for:", id);
};

// Auto Init
(function() {
    function init() {
        if (document.getElementById('addFriendModal')) return; // Already injected
        
        console.log("FriendsManager: Injecting modal and initializing...");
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
        } else {
            // Wait for Supabase if not loaded yet
            let attempts = 0;
            const checkSupa = setInterval(() => {
                attempts++;
                if (window.supabase) {
                    clearInterval(checkSupa);
                    FriendsManager.init();
                } else if (attempts > 50) {
                    clearInterval(checkSupa);
                    console.error("FriendsManager: Supabase failed to load after 5 seconds.");
                }
            }, 100);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
