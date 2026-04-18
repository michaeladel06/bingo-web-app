/**
 * Friends and Profile Manager
 * Handles:
 * - Fetching/displaying friends in sidebar
 * - Searching/Adding friends (Friend Requests)
 * - Notifications for pending requests and new social activity
 * - Fast, Simple Real-time Chat
 */

const FriendsManager = {
    user: null,
    profile: null,
    friends: [],
    pendingRequests: [],
    socialActivity: [], 
    allFriendships: [], 
    currentChatId: null,
    typingTimeouts: {},
    socialChannel: null,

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

            this.loadFromCache();
            await this.loadProfile();
            await this.refreshData();

            this.setupRealtime();
            this.updateUserUI();
            this.renderFriendsSidebar();
            this.setupNotificationsUI();
            this.renderNotifications();
            console.log("FriendsManager: Initialization complete.");
        } catch (err) {
            console.error("FriendsManager: Init failed:", err);
        }
    },

    setupRealtime() {
        console.log("FriendsManager: Setting up Realtime...");
        
        const channelId = `social-fast-${this.user.id.substring(0, 8)}`;
        this.socialChannel = window.supabase.channel(channelId, {
            config: { broadcast: { self: false } }
        });

        this.socialChannel
            .on('broadcast', { event: 'typing' }, (payload) => {
                if (payload.payload.senderId === this.currentChatId) {
                    this.showTypingIndicator(true);
                }
            })
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, p => this.handleSocialChange(p.new))
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'shares' }, p => this.handleSocialChange(p.new))
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, p => this.handleSocialChange(p.new, true))
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'shares' }, p => this.handleSocialChange(p.new, true))
            .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, () => {
                this.refreshData().then(() => this.renderFriendsSidebar());
            })
            .subscribe();

        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                this.refreshData().then(() => {
                    this.renderFriendsSidebar();
                    this.renderNotifications();
                    if(this.currentChatId) this.viewChat(this.currentChatId, true);
                });
            }
        });
    },

    async handleSocialChange(newItem, isUpdate = false) {
        await this.loadSocialData();
        this.renderFriendsSidebar();
        this.renderNotifications();
        
        if (this.currentChatId && (newItem.sender_id === this.currentChatId || newItem.receiver_id === this.currentChatId)) {
            if (!isUpdate) this.showTypingIndicator(false);
            this.viewChat(this.currentChatId, true);
        }
    },

    showTypingIndicator(show) {
        const list = document.getElementById('chatMessages'); if (!list) return;
        let indicator = document.getElementById('typingIndicator');
        if (show) {
            if (!indicator) {
                indicator = document.createElement('div'); indicator.id = 'typingIndicator'; indicator.className = 'typing-indicator';
                indicator.innerHTML = `<div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>`;
                list.appendChild(indicator); list.scrollTop = list.scrollHeight;
            }
            if (this.typingTimeouts[this.currentChatId]) clearTimeout(this.typingTimeouts[this.currentChatId]);
            this.typingTimeouts[this.currentChatId] = setTimeout(() => this.showTypingIndicator(false), 3000);
        } else if (indicator) indicator.remove();
    },

    notifyTyping() {
        if (!this.socialChannel || !this.currentChatId) return;
        this.socialChannel.send({ type: 'broadcast', event: 'typing', payload: { senderId: this.user.id } });
    },

    showToast(msg, type = 'success') {
        const t = document.createElement('div');
        t.innerText = msg;
        t.style.cssText = `position: fixed; bottom: 30px; left: 50%; transform: translateX(-50%) translateY(100px); background: ${type==='success'?'#10b981':'#ef4444'}; color: white; padding: 12px 24px; border-radius: 12px; font-weight: 600; font-size: 0.9rem; z-index: 9999; transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275); box-shadow: 0 10px 30px rgba(0,0,0,0.3);`;
        document.body.appendChild(t);
        setTimeout(() => t.style.transform = 'translateX(-50%) translateY(0)', 100);
        setTimeout(() => { t.style.transform = 'translateX(-50%) translateY(100px)'; setTimeout(() => t.remove(), 400); }, 3000);
    },

    loadFromCache() {
        try {
            const cp = localStorage.getItem(`bingo_profile_${this.user.id}`);
            if (cp) { this.profile = JSON.parse(cp); this.updateUserUI(); }
            const cf = localStorage.getItem(`bingo_friends_${this.user.id}`);
            if (cf) { this.friends = JSON.parse(cf); this.renderFriendsSidebar(); }
            const cs = localStorage.getItem(`bingo_social_${this.user.id}`);
            if (cs) { this.socialActivity = JSON.parse(cs); this.renderNotifications(); }
        } catch (e) {}
    },

    async refreshData() {
        await Promise.all([this.loadFriends(), this.loadRequests(), this.loadSocialData(), this.loadAllFriendships()]);
        localStorage.setItem(`bingo_friends_${this.user.id}`, JSON.stringify(this.friends));
        localStorage.setItem(`bingo_social_${this.user.id}`, JSON.stringify(this.socialActivity));
    },

    generateFriendCode() {
        return Math.random().toString(36).substring(2, 8).toUpperCase();
    },

    async loadProfile() {
        const { data } = await window.supabase.from('profiles').select('*').eq('id', this.user.id).maybeSingle();
        if (data) { 
            this.profile = data; 
            if (!this.profile.friend_code) {
                const code = this.generateFriendCode();
                await window.supabase.from('profiles').update({ friend_code: code }).eq('id', this.user.id);
                this.profile.friend_code = code;
            }
            localStorage.setItem(`bingo_profile_${this.user.id}`, JSON.stringify(this.profile)); 
            this.updateUserUI(); 
        }
    },

    async loadAllFriendships() {
        const { data } = await window.supabase.from('friendships').select('*').or(`user_id.eq.${this.user.id},friend_id.eq.${this.user.id}`);
        if (data) this.allFriendships = data;
    },

    async loadFriends() {
        const { data } = await window.supabase.from('friendships').select(`id, user_id, friend_id, status, user:profiles!friendships_user_id_fkey(*), friend:profiles!friendships_friend_id_fkey(*)`).or(`user_id.eq.${this.user.id},friend_id.eq.${this.user.id}`).eq('status', 'accepted');
        if (data) this.friends = data.map(f => f.user_id === this.user.id ? f.friend : f.user).filter(Boolean);
    },

    async loadRequests() {
        const { data } = await window.supabase.from('friendships').select(`id, user_id, friend_id, status, profiles!friendships_user_id_fkey(*)`).eq('friend_id', this.user.id).eq('status', 'pending');
        if (data) this.pendingRequests = data;
    },

    async loadSocialData() {
        const [sR, mR] = await Promise.all([
            window.supabase.from('shares').select(`*, sender:profiles!shares_sender_id_fkey(*), receiver:profiles!shares_receiver_id_fkey(*)`).or(`receiver_id.eq.${this.user.id},sender_id.eq.${this.user.id}`),
            window.supabase.from('messages').select(`*, sender:profiles!messages_sender_id_fkey(*), receiver:profiles!messages_receiver_id_fkey(*)`).or(`receiver_id.eq.${this.user.id},sender_id.eq.${this.user.id}`)
        ]);
        this.socialActivity = [...(sR.data||[]).map(s=>({...s,msgType:'share'})), ...(mR.data||[]).map(m=>({...m,msgType:'text'}))].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
    },

    updateUserUI() {
        const imgs = document.querySelectorAll('.user-avatar-top');
        const url = this.profile?.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Default';
        imgs.forEach(i=>i.src=url);
    },

    renderFriendsSidebar() {
        const list = document.getElementById('friendsList'); if (!list) return;
        let html = '';
        if (this.friends.length === 0) html += `<div style="padding:10px; font-size:0.8rem; color:var(--text-muted); text-align:center;">No friends yet.</div>`;
        else html += this.friends.map(f => {
            const count = this.socialActivity.filter(s => s.sender_id === f.id && s.receiver_id === this.user.id && s.status === 'pending').length;
            return `<div class="friends-user" onclick="viewChat('${f.id}')"><img src="${f.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=' + f.id}" class="friends-avatar"><span class="friends-user-name">${f.first_name || 'User'}</span>${count > 0 ? `<span class="chat-count-badge">${count}</span>` : ''}</div>`;
        }).join('');
        html += `<button class="nav-item add-friend-nav-item" onclick="openAddFriendModal(); event.stopPropagation();" style="margin-top:12px; border:1px dashed var(--border); background:transparent; justify-content:center; width:calc(100% - 10px); margin-left:5px; border-radius:12px;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg><span class="nav-label" style="margin-left:8px; font-weight:700;">Add Friend</span></button>`;
        list.innerHTML = html;
    },

    renderLoginPrompt() {
        const list = document.getElementById('friendsList'); if (!list) return;
        list.innerHTML = `<div style="padding:15px; text-align:center;"><p style="font-size:0.75rem; color:var(--text-muted); margin-bottom:10px;">Sign in to see friends</p><button onclick="window.location.href='signin.html'" class="btn-primary" style="padding:8px 16px; font-size:0.8rem; border-radius:8px; width:100%;">Sign In</button></div>`;
    },

    setupNotificationsUI() {
        const btn = document.querySelector('.notif-btn'); if (!btn || document.getElementById('notifDropdown')) return;
        const drop = document.createElement('div'); drop.id = 'notifDropdown'; drop.className = 'notif-dropdown';
        drop.innerHTML = `<div class="notif-header"><span class="notif-title">Notifications</span><button class="notif-clear-all" onclick="handleClearAllNotifs(event)">Clear Notifications</button></div><div class="notif-list" id="notifList"><div class="notif-empty">No new notifications</div></div>`;
        const wrap = document.createElement('div'); wrap.className = 'notif-btn-wrapper';
        btn.parentNode.insertBefore(wrap, btn); wrap.appendChild(btn); wrap.appendChild(drop);
        btn.onclick = (e) => { e.stopPropagation(); drop.classList.toggle('active'); };
        document.addEventListener('click', () => drop.classList.remove('active'));
        drop.onclick = (e) => e.stopPropagation();
    },

    renderNotifications() {
        const list = document.getElementById('notifList'); const dot = document.querySelector('.notif-dot'); const clear = document.querySelector('.notif-clear-all');
        if (!list) return;
        const pend = this.socialActivity.filter(s => s.receiver_id === this.user.id && s.status === 'pending');
        const total = this.pendingRequests.length + pend.length;
        if (total === 0) { list.innerHTML = '<div class="notif-empty">No new notifications</div>'; if (dot) dot.classList.remove('active'); if (clear) clear.style.display = 'none'; }
        else {
            if (dot) dot.classList.add('active'); if (clear) clear.style.display = pend.length > 0 ? 'block' : 'none';
            let h = '';
            h += this.pendingRequests.map(req => {
                const s = req.profiles;
                return `<div class="notif-item"><img src="${s.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=' + s.id}" class="notif-avatar"><div class="notif-info"><div class="notif-text"><strong>${s.first_name || 'Someone'}</strong> sent you a friend request.</div><div class="notif-actions"><button class="notif-btn-mini notif-btn-accept" onclick="handleAcceptFriend('${req.id}')">Accept</button><button class="notif-btn-mini notif-btn-deny" onclick="handleDenyFriend('${req.id}')">Decline</button></div></div></div>`;
            }).join('');
            const fb = {}; pend.forEach(a => { if(!fb[a.sender_id]) fb[a.sender_id] = {count:0, sender:a.sender}; fb[a.sender_id].count++; });
            h += Object.values(fb).map(f => `<div class="notif-item" onclick="viewChat('${f.sender.id}')" style="cursor:pointer;"><img src="${f.sender.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=' + f.sender.id}" class="notif-avatar"><div class="notif-info"><div class="notif-text"><strong>${f.sender.first_name || 'Someone'}</strong> sent you ${f.count} new message${f.count > 1 ? 's' : ''}.</div><div style="font-size:0.7rem; color:var(--red); margin-top:4px; font-weight:700;">Open Chat</div></div></div>`).join('');
            list.innerHTML = h;
        }
    },

    async shareMedia(fid, med, msg) {
        if (!this.user) return { error: 'Signin needed' };
        try {
            const { error } = await window.supabase.from('shares').insert({ sender_id: this.user.id, receiver_id: fid, content_id: med.id.toString(), title: med.title, image: med.image, type: med.type === 'series' ? 'tv' : 'movie', message: msg || null });
            if (error) throw error;
            await this.loadSocialData(); return { success: true };
        } catch (e) { return { error: e.message }; }
    },

    async sendMessage(fid, text) {
        if (!this.user || !text.trim()) return;
        const msgText = text.trim();
        try {
            const tempId = 'temp-'+Date.now();
            const tempItem = { id: tempId, sender_id: this.user.id, receiver_id: fid, content: msgText, status: 'sending', created_at: new Date().toISOString(), msgType: 'text', sender: this.profile };
            this.socialActivity.unshift(tempItem);
            this.viewChat(fid, true);
            const { error } = await window.supabase.from('messages').insert({ sender_id: this.user.id, receiver_id: fid, content: msgText });
            if (error) throw error;
            await this.loadSocialData();
            this.viewChat(fid, true);
        } catch (e) { console.error("Msg failed:", e); }
    },

    async viewChat(fid, isRefresh = false) {
        const friend = this.friends.find(f => f.id === fid); if (!friend) return;
        this.currentChatId = fid;
        const modal = document.getElementById('chatModal'); if (!modal) return;
        const list = document.getElementById('chatMessages');

        if (!isRefresh) {
            modal.style.display = 'flex';
            document.getElementById('chatTitle').textContent = friend.first_name || 'Chat';
            document.getElementById('chatAvatar').src = friend.avatar_url || `https://api.dicebear.com/7.x/bottts-neutral/svg?seed=${friend.id}`;
            const friendEls = document.querySelectorAll('.friends-user');
            friendEls.forEach(el => { if (el.querySelector('.friends-user-name')?.textContent === friend.first_name) { const badge = el.querySelector('.chat-count-badge'); if(badge) badge.remove(); } });
            const unread = this.socialActivity.filter(s => s.sender_id === fid && s.receiver_id === this.user.id && s.status === 'pending');
            if (unread.length > 0) {
                const sIds = unread.filter(s => s.msgType === 'share').map(s => s.id);
                const mIds = unread.filter(s => s.msgType === 'text').map(s => s.id);
                if (sIds.length > 0) window.supabase.from('shares').update({ status: 'read' }).in('id', sIds).then(()=>{});
                if (mIds.length > 0) window.supabase.from('messages').update({ status: 'read' }).in('id', mIds).then(()=>{});
                this.socialActivity.forEach(s => { if(s.sender_id === fid && s.receiver_id === this.user.id) s.status = 'read'; });
                this.renderNotifications();
            }
        }

        // Only show messages after the user's local clear timestamp ("clear for me" logic)
        const clearKey = `bingo_chat_cleared_${this.user.id}_${fid}`;
        const clearTimestamp = localStorage.getItem(clearKey);
        const timeline = this.socialActivity
            .filter(s => (s.sender_id === fid && s.receiver_id === this.user.id) || (s.sender_id === this.user.id && s.receiver_id === fid))
            .filter(s => !clearTimestamp || new Date(s.created_at) > new Date(clearTimestamp))
            .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
        
        list.innerHTML = timeline.length === 0 ? `<div style="text-align:center; color:var(--text-dim); padding:40px 0; font-size:0.85rem;">Say hi to ${friend.first_name}!</div>` : timeline.map(s => {
            const isMe = s.sender_id === this.user.id;
            const time = new Date(s.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
            const isRead = s.status === 'read';
            let statusIcon = ''; if (isMe) { if (s.status === 'sending') statusIcon = '...'; else if (isRead) statusIcon = '✓✓'; else statusIcon = '✓'; }

            if (s.msgType === 'share') {
                return `<div class="chat-msg-item ${isMe?'msg-me':'msg-friend'}"><div class="chat-msg-bubble chat-msg-media"><div style="font-size:0.65rem; color:var(--red); font-weight:800; margin-bottom:6px; opacity:0.9;">SHARED ${s.type.toUpperCase()}</div><div style="display:flex; gap:12px;"><img src="${s.image}" style="width:60px; height:90px; border-radius:8px; object-fit:cover;"><div style="flex:1;"><div style="font-weight:700; font-size:0.95rem;">${s.title}</div>${s.message?`<div style="margin-top:6px; font-size:0.85rem; font-style:italic;">"${s.message}"</div>`:''}<button class="btn-primary" style="margin-top:10px; padding:5px 12px; font-size:0.75rem; border-radius:8px;" onclick="window.location.href='${s.type==='tv'?'series.html?id='+s.content_id:'movie.html?id='+s.content_id}'">Watch</button></div></div><span class="msg-time">${time} <span style="font-size:10px; opacity:0.6; margin-left:2px;">${statusIcon}</span></span></div></div>`;
            }
            return `<div class="chat-msg-item ${isMe?'msg-me':'msg-friend'}"><div class="chat-msg-bubble">${s.content}<span class="msg-time">${time} <span style="font-size:10px; opacity:0.6; margin-left:2px;">${statusIcon}</span></span></div></div>`;
        }).join('');
        list.scrollTop = list.scrollHeight;
        
        if (!isRefresh) {
            const inp = modal.querySelector('input'); const btn = modal.querySelector('.chat-input-area button');
            inp.oninput = () => this.notifyTyping();
            inp.onkeydown = (e) => { if (e.key === 'Enter') { this.sendMessage(fid, inp.value); inp.value = ''; }};
            btn.onclick = () => { this.sendMessage(fid, inp.value); inp.value = ''; };
        }
    },

    async clearAllNotifications() {
        try {
            console.log("FriendsManager: Clearing all notifications...");
            const pend = this.socialActivity.filter(s => s.receiver_id === this.user.id && s.status === 'pending');
            const sIds = pend.filter(s => s.msgType === 'share').map(s => s.id);
            const mIds = pend.filter(s => s.msgType === 'text').map(s => s.id);
            
            if (sIds.length > 0) {
                const { error } = await window.supabase.from('shares').update({ status: 'read' }).in('id', sIds);
                if (error) throw error;
            }
            if (mIds.length > 0) {
                const { error } = await window.supabase.from('messages').update({ status: 'read' }).in('id', mIds);
                if (error) throw error;
            }
            
            await this.refreshData();
            this.renderNotifications();
            this.renderFriendsSidebar();
            this.showToast("All notifications cleared!");
        } catch (e) {
            console.error("FriendsManager: Failed to clear notifications:", e);
            this.showToast("Failed to clear notifications", "error");
        }
    },

    clearChat(fid) {
        // Save the current timestamp locally — only hides messages for THIS user
        const clearKey = `bingo_chat_cleared_${this.user.id}_${fid}`;
        localStorage.setItem(clearKey, new Date().toISOString());

        // Animate the chat list out, then show empty state
        const chatList = document.getElementById('chatMessages');
        if (chatList) {
            chatList.classList.add('chat-clearing');
            setTimeout(() => {
                chatList.innerHTML = `<div style="text-align:center; color:var(--text-dim); padding:40px 0; font-size:0.85rem;">No messages yet. Say hi!</div>`;
                chatList.classList.remove('chat-clearing');
            }, 300);
        }

        this.showToast("Chat cleared for you");
    },

    async searchUsers(q) { 
        if (!q || q.length < 2 || !this.user) return []; 
        q = q.trim();
        let query = window.supabase.from('profiles').select('*');
        if (q.length === 6) {
            query = query.or(`first_name.ilike.%${q}%,friend_code.eq.${q.toUpperCase()}`);
        } else {
            query = query.ilike('first_name', `%${q}%`);
        }
        const { data } = await query.neq('id', this.user.id).limit(5); 
        return data || []; 
    },

    getFriendshipStatus(oid) { const f = this.allFriendships.find(f => f.user_id === oid || f.friend_id === oid); if (!f) return null; if (f.status === 'accepted') return 'friend'; return f.user_id === this.user.id ? 'sent' : 'received'; },

    async addFriend(fid) { if (!this.user) return { error: 'Signin needed' }; try { await window.supabase.from('friendships').insert({ user_id: this.user.id, friend_id: fid, status: 'pending' }); await this.refreshData(); return { success: true }; } catch (e) { return { error: e.message }; } },

    async respondToRequest(rid, acc) { try { if (acc) await window.supabase.from('friendships').update({ status: 'accepted' }).eq('id', rid); else await window.supabase.from('friendships').delete().eq('id', rid); await this.refreshData(); this.renderFriendsSidebar(); this.renderNotifications(); return true; } catch (e) { return false; } }
};

// Global Helpers
window.openAddFriendModal = () => { const m = document.getElementById('addFriendModal'); if (m) { m.style.display = 'flex'; m.querySelector('.friend-search-input')?.focus(); }};
window.closeAddFriendModal = () => { const m = document.getElementById('addFriendModal'); if (m) m.style.display = 'none'; };
window.openShareModal = () => {
    const modal = document.getElementById('shareMediaModal'); if (!modal) return;
    const list = document.getElementById('friendShareList'); if (!list) return;
    if (FriendsManager.friends.length === 0) list.innerHTML = `<div style="padding:20px; text-align:center; color:var(--text-dim); font-size:0.9rem;">No friends yet.</div>`;
    else list.innerHTML = FriendsManager.friends.map(f => `<div class="share-friend-item" onclick="handleShareToFriend('${f.id}')"><img src="${f.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=' + f.id}" class="share-friend-avatar"><span class="share-friend-name">${f.first_name || 'User'}</span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg></div>`).join('');
    modal.style.display = 'flex';
};
window.closeShareModal = () => { const m = document.getElementById('shareMediaModal'); if (m) m.style.display = 'none'; };
window.closeChatModal = () => { const m = document.getElementById('chatModal'); if (m) { m.style.display = 'none'; FriendsManager.currentChatId = null; } };
window.handleShareToFriend = async (fid) => {
    const med = window.currentMovie || window.currentSeries; if (!med) return;
    const msg = document.getElementById('shareMessage')?.value || '';
    const items = document.querySelectorAll('.share-friend-item'); items.forEach(it => it.style.pointerEvents = 'none');
    const { success, error } = await FriendsManager.shareMedia(fid, med, msg);
    if (success) { FriendsManager.showToast("Invitation sent!"); closeShareModal(); if (document.getElementById('shareMessage')) document.getElementById('shareMessage').value = ''; }
    else { FriendsManager.showToast("Failed: " + error, 'error'); items.forEach(it => it.style.pointerEvents = 'auto'); }
};
window.handleUserSearch = async (e) => {
    const q = e.target.value; const res = document.getElementById('friendSearchResults'); if (!res || q.length < 2) { if(res) res.innerHTML=''; return; }
    res.innerHTML = '<div style="padding:10px; text-align:center; color:var(--text-dim);">Searching...</div>';
    const users = await FriendsManager.searchUsers(q); if (users.length === 0) { res.innerHTML = '<div style="padding:10px; text-align:center; color:var(--text-dim);">No users found.</div>'; return; }
    res.innerHTML = users.map(user => {
        const s = FriendsManager.getFriendshipStatus(user.id);
        let bh = (s === 'friend') ? `<button class="add-btn" style="background:#444; pointer-events:none;">Friend</button>` :
                 (s === 'sent') ? `<button class="add-btn" style="background:var(--border); pointer-events:none; color:var(--text-dim);">Requested</button>` :
                 (s === 'received') ? `<button class="add-btn" onclick="openNotifications()">Respond</button>` :
                 `<button class="add-btn" id="btn-add-${user.id}" onclick="handleAddFriend('${user.id}')">Add</button>`;
        return `<div class="user-result-item"><img src="${user.avatar_url || 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=' + user.id}" class="result-avatar"><div class="result-info"><div class="result-name">${user.first_name || 'User'}</div></div>${bh}</div>`;
    }).join('');
};
window.handleAddFriend = async (id) => {
    const b = document.getElementById(`btn-add-${id}`); if (b) { b.innerText = 'Requesting...'; b.disabled = true; }
    const { success, error } = await FriendsManager.addFriend(id);
    if (success && b) { b.innerText = 'Sent'; b.style.background = '#10b981'; FriendsManager.showToast("Request sent!"); setTimeout(() => closeAddFriendModal(), 1200); }
    else if(b) { b.innerText = 'Add'; b.disabled = false; FriendsManager.showToast(error || "Failed.", 'error'); }
};
window.handleAcceptFriend = async (id) => { await FriendsManager.respondToRequest(id, true); FriendsManager.showToast("Accepted!"); };
window.handleDenyFriend = async (id) => { await FriendsManager.respondToRequest(id, false); };
window.openNotifications = () => { document.querySelector('.notif-btn')?.click(); closeAddFriendModal(); };
window.viewChat = (fid) => { FriendsManager.viewChat(fid); };
window.handleClearAllNotifs = async (e) => { if(e) e.stopPropagation(); await FriendsManager.clearAllNotifications(); };
window.handleClearChat = async () => { if(FriendsManager.currentChatId) await FriendsManager.clearChat(FriendsManager.currentChatId); };

// Auto Init
(function() {
    function init() {
        if (document.getElementById('addFriendModal')) return;
        const h = `<div class="modal-overlay" id="addFriendModal"><div class="modal-content"><button class="modal-close" onclick="closeAddFriendModal()"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg></button><div class="modal-title">Add Friends</div><div class="modal-subtitle">Find people you know.</div><div class="friend-search-input-wrap"><input type="text" class="friend-search-input" placeholder="Search..." oninput="handleUserSearch(event)"></div><div class="search-results-list" id="friendSearchResults"></div></div></div><div class="modal-overlay" id="chatModal"><div class="modal-content chat-modal-content" style="max-width:450px; height:600px; display:flex; flex-direction:column; background:rgba(15,15,20,0.95); backdrop-filter:blur(20px); border:1px solid rgba(255,255,255,0.1); box-shadow:0 20px 50px rgba(0,0,0,0.5);"><button class="modal-close" onclick="closeChatModal()"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg></button><div class="chat-header" style="display:flex; align-items:center; gap:15px; padding-bottom:20px; border-bottom:1px solid rgba(255,255,255,0.08);"><img id="chatAvatar" src="" style="width:45px; height:45px; border-radius:50%; border:2px solid var(--red); padding:2px; background:rgba(0,0,0,0.2);"><div style="flex:1;"><div style="display:flex; align-items:center; justify-content:space-between; width:100%;"><div id="chatTitle" style="font-weight:800; font-size:1.2rem; background:linear-gradient(to right, #fff, #aaa); -webkit-background-clip:text; -webkit-text-fill-color:transparent;">Chat</div><button class="notif-clear-all" onclick="handleClearChat()" style="background:rgba(255,0,0,0.1); border-color:rgba(255,0,0,0.2); color:var(--red); margin-right:40px; font-size:0.65rem; padding:4px 10px;">Clear Chat</button></div></div></div><div class="chat-messages" id="chatMessages" style="flex:1; overflow-y:auto; padding:20px 10px; display:flex; flex-direction:column; gap:8px;"></div><div class="chat-input-area" style="padding-top:20px; border-top:1px solid rgba(255,255,255,0.08); display:flex; gap:12px;"><input type="text" placeholder="Type a message..." style="flex:1; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1); border-radius:15px; padding:12px 18px; color:#fff; font-size:0.9rem;"><button class="btn-primary" style="padding:0 18px; border-radius:15px; background:var(--red); border:none; cursor:pointer;"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg></button></div></div></div>`;
        document.body.insertAdjacentHTML('beforeend', h); if (window.supabase) FriendsManager.init(); else { let a = 0; const c = setInterval(() => { if (++a > 50) clearInterval(c); if (window.supabase) { clearInterval(c); FriendsManager.init(); } }, 100); }
    }
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();

