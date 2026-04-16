/**
 * Friends and Profile Manager
 * Handles:
 * - Fetching/displaying friends in sidebar
 * - Searching/Adding friends (Friend Requests)
 * - Notifications for pending requests and movie shares
 * - Updating profile photo
 * - Media sharing between friends
 * - Simple Chat interface for shares and messages
 */

const FriendsManager = {
    user: null,
    profile: null,
    friends: [],
    pendingRequests: [],
    pendingShares: [],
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
            }
            
            const cachedShares = localStorage.getItem(`bingo_shares_${this.user.id}`);
            if (cachedShares) {
                this.pendingShares = JSON.parse(cachedShares);
            }
            
            this.renderNotifications();
        } catch (e) {
            console.warn("Cache load failed:", e);
        }
    },

    async refreshData() {
        await Promise.all([
            this.loadFriends(),
            this.loadRequests(),
            this.loadShares(),
            this.loadAllFriendships()
        ]);
        // Update caches
        localStorage.setItem(`bingo_friends_${this.user.id}`, JSON.stringify(this.friends));
        localStorage.setItem(`bingo_requests_${this.user.id}`, JSON.stringify(this.pendingRequests));
        localStorage.setItem(`bingo_shares_${this.user.id}`, JSON.stringify(this.pendingShares));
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

    async loadShares() {
        // Load shares received AND SENT to show in chat
        const { data } = await window.supabase
            .from('shares')
            .select(`*, sender:profiles!shares_sender_id_fkey(*), receiver:profiles!shares_receiver_id_fkey(*)`)
            .or(`receiver_id.eq.${this.user.id},sender_id.eq.${this.user.id}`)
            .order('created_at', { ascending: false });
        if (data) {
            this.pendingShares = data;
        }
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
                <div class="friends-user" onclick="viewChat('${friend.id}')">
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

        // For notifications, only show RECEIVED pending shares
        const receivedShares = this.pendingShares.filter(s => s.receiver_id === this.user.id && s.status === 'pending');
        const total = this.pendingRequests.length + receivedShares.length;

        if (total === 0) {
            list.innerHTML = '<div class="notif-empty">No new notifications</div>';
            if (dot) dot.classList.remove('active');
        } else {
            if (dot) dot.classList.add('active');
            let html = '';
            
            // Friend Requests
            html += this.pendingRequests.map(req => {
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

            // Media Shares
            html += receivedShares.map(share => {
                const sender = share.sender;
                if (!sender) return '';
                const url = share.type === 'tv' ? `series.html?id=${share.content_id}` : `movie.html?id=${share.content_id}`;
                return `
                    <div class="notif-item notif-item-share">
                        <div style="display: flex; gap: 10px; width: 100%;">
                            <img src="${sender.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=' + sender.id}" class="notif-avatar">
                            <div class="notif-info">
                                <div class="notif-text"><strong>${sender.first_name || 'Someone'}</strong> shared something with you:</div>
                            </div>
                        </div>
                        ${share.message ? `<div class="notif-share-msg" style="font-size: 0.8rem; font-style: italic; color: var(--text-dim); margin-top: 5px; padding-left: 45px;">"${share.message}"</div>` : ''}
                        <div class="notif-share-content" onclick="window.location.href='${url}'">
                            <img src="${share.image}" class="notif-share-poster">
                            <div class="notif-share-info">
                                <div class="notif-share-title">${share.title}</div>
                                <div class="notif-share-type">${share.type === 'tv' ? 'Series' : 'Movie'}</div>
                                <button class="notif-btn-mini" style="margin-top: 5px; width: fit-content;">Watch Now</button>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

            list.innerHTML = html;
        }
    },

    async shareMedia(friendId, media, message) {
        if (!this.user) return { error: 'Please sign in.' };
        try {
            const { error } = await window.supabase.from('shares').insert({
                sender_id: this.user.id,
                receiver_id: friendId,
                content_id: media.id.toString(),
                title: media.title,
                image: media.image,
                type: media.type === 'series' ? 'tv' : 'movie',
                message: message || null
            });
            if (error) throw error;
            await this.refreshData(); // Refresh to show in chat
            return { success: true };
        } catch (err) {
            return { error: err.message || err };
        }
    },

    async viewChat(friendId) {
        const friend = this.friends.find(f => f.id === friendId);
        if (!friend) return;

        const modal = document.getElementById('chatModal');
        if (!modal) return;

        const title = document.getElementById('chatTitle');
        const avatar = document.getElementById('chatAvatar');
        const list = document.getElementById('chatMessages');

        title.textContent = friend.first_name || 'Chat';
        avatar.src = friend.avatar_url || `https://api.dicebear.com/7.x/bottts-neutral/svg?seed=${friend.id}`;
        
        // Filter shares for this specific friend (sent or received)
        const myShares = this.pendingShares.filter(s => 
            (s.sender_id === friendId && s.receiver_id === this.user.id) || 
            (s.sender_id === this.user.id && s.receiver_id === friendId)
        ).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
        
        if (myShares.length === 0) {
            list.innerHTML = `<div style="text-align:center; color:var(--text-dim); padding:40px 0; font-size:0.85rem;">No shared history yet. Try sharing a movie!</div>`;
        } else {
            list.innerHTML = myShares.map(s => {
                const isMe = s.sender_id === this.user.id;
                return `
                    <div class="chat-msg-item ${isMe ? 'msg-me' : 'msg-friend'}" style="display: flex; flex-direction: column; align-items: ${isMe ? 'flex-end' : 'flex-start'};">
                        <div class="chat-msg-bubble" style="max-width: 85%; background: ${isMe ? 'rgba(255, 107, 107, 0.15)' : 'rgba(255, 255, 255, 0.05)'}; border: 1px solid ${isMe ? 'rgba(255, 107, 107, 0.3)' : 'var(--border)'}; border-radius: 15px; padding: 12px; position: relative;">
                            <div style="font-size: 0.65rem; color: var(--red); font-weight: 800; margin-bottom: 6px; letter-spacing: 0.5px; opacity: 0.9;">SHARED ${s.type === 'tv' ? 'SERIES' : 'MOVIE'}</div>
                            <div style="display: flex; gap: 12px;">
                                <img src="${s.image}" style="width: 60px; height: 90px; border-radius: 8px; object-fit: cover; box-shadow: 0 4px 12px rgba(0,0,0,0.3);">
                                <div style="flex: 1;">
                                    <div style="font-weight: 700; font-size: 0.95rem; line-height: 1.2; margin-bottom: 4px;">${s.title}</div>
                                    ${s.message ? `<div style="margin-top: 6px; font-size: 0.85rem; opacity: 0.9; font-style: italic; color: #fff; line-height: 1.4;">"${s.message}"</div>` : ''}
                                    <button class="btn-primary" style="margin-top: 10px; padding: 5px 12px; font-size: 0.75rem; border-radius: 8px;" onclick="window.location.href='${s.type === 'tv' ? 'series.html?id=' + s.content_id : 'movie.html?id=' + s.content_id}'">Watch Now</button>
                                </div>
                            </div>
                            <div style="font-size: 0.65rem; color: var(--text-muted); margin-top: 8px; text-align: right;">${new Date(s.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</div>
                        </div>
                    </div>
                `;
            }).join('');
        }

        modal.style.display = 'flex';
        list.scrollTop = list.scrollHeight;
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

window.openShareModal = () => {
    const modal = document.getElementById('shareMediaModal');
    if (!modal) return;
    
    const list = document.getElementById('friendShareList');
    if (!list) return;

    if (FriendsManager.friends.length === 0) {
        list.innerHTML = `<div style="padding: 20px; text-align: center; color: var(--text-dim); font-size: 0.9rem;">You don't have any friends to share with yet!</div>`;
    } else {
        list.innerHTML = FriendsManager.friends.map(f => `
            <div class="share-friend-item" onclick="handleShareToFriend('${f.id}')">
                <img src="${f.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=' + f.id}" class="share-friend-avatar">
                <span class="share-friend-name">${f.first_name || 'User'}</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="color: var(--red); opacity: 0.5;">
                    <line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                </svg>
            </div>
        `).join('');
    }
    
    modal.style.display = 'flex';
};

window.closeShareModal = () => {
    const modal = document.getElementById('shareMediaModal');
    if (modal) modal.style.display = 'none';
};

window.closeChatModal = () => {
    const modal = document.getElementById('chatModal');
    if (modal) modal.style.display = 'none';
};

window.handleShareToFriend = async (friendId) => {
    const media = window.currentMovie || window.currentSeries;
    if (!media) return;
    
    const msg = document.getElementById('shareMessage')?.value || '';
    
    // Show loading
    const items = document.querySelectorAll('.share-friend-item');
    items.forEach(it => it.style.pointerEvents = 'none');
    
    const { success, error } = await FriendsManager.shareMedia(friendId, media, msg);
    
    if (success) {
        alert("Invitation sent successfully!");
        closeShareModal();
    } else {
        alert("Failed to share: " + error);
        items.forEach(it => it.style.pointerEvents = 'auto');
    }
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
window.viewChat = (friendId) => { FriendsManager.viewChat(friendId); };

// Auto Init
(function() {
    function init() {
        if (document.getElementById('addFriendModal')) return;
        const modalsHTML = `
            <div class="modal-overlay" id="addFriendModal">
                <div class="modal-content">
                    <button class="modal-close" onclick="closeAddFriendModal()"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
                    <div class="modal-title">Add Friends</div>
                    <div class="modal-subtitle">Find people you know and browse together.</div>
                    <div class="friend-search-input-wrap"><input type="text" class="friend-search-input" placeholder="Search by name..." oninput="handleUserSearch(event)"></div>
                    <div class="search-results-list" id="friendSearchResults"></div>
                </div>
            </div>
            
            <div class="modal-overlay" id="chatModal">
                <div class="modal-content chat-modal-content" style="max-width: 450px; height: 600px; display: flex; flex-direction: column; background: rgba(15,15,20,0.95); backdrop-filter: blur(20px); border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 20px 50px rgba(0,0,0,0.5);">
                    <button class="modal-close" onclick="closeChatModal()"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
                    <div class="chat-header" style="display: flex; align-items: center; gap: 15px; padding-bottom: 20px; border-bottom: 1px solid rgba(255,255,255,0.08);">
                        <img id="chatAvatar" src="" style="width: 45px; height: 45px; border-radius: 50%; border: 2px solid var(--red); padding: 2px; background: rgba(0,0,0,0.2);">
                        <div>
                            <div id="chatTitle" style="font-weight: 800; font-size: 1.2rem; background: linear-gradient(to right, #fff, #aaa); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">Chat</div>
                            <div style="font-size: 0.75rem; color: var(--text-muted); display: flex; align-items: center; gap: 5px;">
                                <span style="width: 8px; height: 8px; background: #10b981; border-radius: 50%;"></span>
                                Online
                            </div>
                        </div>
                    </div>
                    <div class="chat-messages" id="chatMessages" style="flex: 1; overflow-y: auto; padding: 20px 5px; display: flex; flex-direction: column; gap: 20px;">
                        <!-- Messages -->
                    </div>
                    <div class="chat-input-area" style="padding-top: 20px; border-top: 1px solid rgba(255,255,255,0.08); display: flex; gap: 12px;">
                        <input type="text" placeholder="Type a message..." style="flex: 1; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); border-radius: 15px; padding: 12px 18px; color: #fff; font-size: 0.9rem; transition: all 0.3s ease;">
                        <button class="btn-primary" style="padding: 0 18px; border-radius: 15px; background: var(--red); box-shadow: 0 4px 15px rgba(255, 107, 107, 0.3); border: none; cursor: pointer; transition: transform 0.2s ease;">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                        </button>
                    </div>
                </div>
            </div>
        `;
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
