/**
 * Settings Page Controller
 */

const SettingsController = {
    profile: null,
    presets: [
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Felix',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Aneka',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Milo',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Luna',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Buster',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Cleo',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Jasper',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Sasha',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Leo',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Mia',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Zoe',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Max',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Ruby',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Jack',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Lily',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Toby',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Oliver',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Sophia',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Charlie',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Grace',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Harry',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Ivy',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=George',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Willow',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Noah',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Ava',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Arthur',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Isla',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Freddie',
        'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Evie'
    ],

    async init() {
        console.log("SettingsController init started");
        
        // Immediate check for cached profile
        if (window.FriendsManager?.profile) {
            console.log("Profile found instantly in cache");
            this.profile = window.FriendsManager.profile;
        } else {
            // Wait for friends.js to initialize if cache not yet populated
            let attempts = 0;
            while (!window.FriendsManager?.profile && attempts < 20) {
                console.log("Waiting for profile... attempt", attempts);
                await new Promise(r => setTimeout(r, 100));
                attempts++;
            }
            this.profile = window.FriendsManager?.profile;
        }

        try {
            this.profile = window.FriendsManager?.profile;
            if (!this.profile) {
                console.log("Profile not in FriendsManager, fetching manually...");
                const { data: { user } } = await window.supabase.auth.getUser();
                if (user) {
                    const { data } = await window.supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
                    this.profile = data;
                }
            }

            if (!this.profile) {
                throw new Error("User profile not found. Please Sign In again.");
            }

            console.log("Profile loaded:", this.profile);
            this.renderPresets();
            this.fillForm();
            
            // Remove skeleton classes to reveal loaded content
            document.querySelectorAll('.skeleton').forEach(el => {
                el.classList.remove('skeleton', 'skeleton-text');
                el.style.width = '';
                el.style.height = '';
            });
            document.querySelectorAll('.skel-icon').forEach(el => {
                el.style.opacity = '1';
            });
        } catch (err) {
            console.error("Initialization error:", err);
            document.body.insertAdjacentHTML('afterbegin', `<div style="position:fixed;top:0;left:0;right:0;background:#ff4444;color:white;padding:12px;z-index:9999;text-align:center;font-weight:600;box-shadow:0 4px 12px rgba(0,0,0,0.2)">${err.message} <a href="signin.html" style="color:white;text-decoration:underline;margin-left:10px;">Login Here</a></div>`);
        }
    },

    renderPresets() {
        const cont = document.getElementById('avatarPresets');
        if (!cont) return;

        cont.innerHTML = this.presets.map(url => `
            <div class="preset-opt ${this.profile.avatar_url === url ? 'selected' : ''}" onclick="SettingsController.selectPreset('${url}')">
                <img src="${url}">
            </div>
        `).join('');
    },

    fillForm() {
        document.getElementById('displayNameInput').value = this.profile.first_name || '';
        const fcInput = document.getElementById('friendCodeInput');
        if (fcInput) fcInput.value = this.profile.friend_code || '';
        document.getElementById('avatarUrlInput').value = this.profile.avatar_url || '';
        document.getElementById('settingsAvatarPreview').src = this.profile.avatar_url || this.presets[0];
        
        // Listen for manual URL changes
        document.getElementById('avatarUrlInput').addEventListener('input', (e) => {
            const url = e.target.value.trim();
            if (url) {
                document.getElementById('settingsAvatarPreview').src = url;
            }
        });
    },

    selectPreset(url) {
        document.getElementById('avatarUrlInput').value = url;
        document.getElementById('settingsAvatarPreview').src = url;
        
        document.querySelectorAll('.preset-opt').forEach(opt => opt.classList.remove('selected'));
        event.currentTarget.classList.add('selected');
    },

    async handleFileUpload(event) {
        console.log("File upload triggered");
        const file = event.target.files[0];
        if (!file) {
            console.log("No file selected");
            return;
        }

        console.log("Selected file:", file.name, file.size);

        const status = document.getElementById('uploadStatus');
        const preview = document.getElementById('settingsAvatarPreview');
        const urlInput = document.getElementById('avatarUrlInput');

        status.innerText = 'Uploading...';
        status.style.color = 'var(--primary)';

        try {
            // Re-check profile just in case
            if (!this.profile) {
                this.profile = window.FriendsManager?.profile;
            }
            
            if (!this.profile) {
                throw new Error("User profile not loaded. Please try refreshing the page.");
            }

            const fileExt = file.name.split('.').pop();
            const fileName = `${this.profile.id}-${Math.random().toString(36).substring(2)}.${fileExt}`;
            const filePath = `${fileName}`;

            const { error: uploadError } = await window.supabase.storage
                .from('avatars')
                .upload(filePath, file);

            if (uploadError) {
                status.innerText = 'Upload failed: ' + uploadError.message;
                status.style.color = '#ff4444';
                alert('Upload failed: ' + uploadError.message);
                return;
            }

            const { data } = window.supabase.storage
                .from('avatars')
                .getPublicUrl(filePath);

            const publicUrl = data.publicUrl;

            // Update UI
            urlInput.value = publicUrl;
            preview.src = publicUrl;
            status.innerText = 'Upload successful!';
            status.style.color = '#10b981';
            
            // Remove preset selections
            document.querySelectorAll('.preset-opt').forEach(opt => opt.classList.remove('selected'));
        } catch (err) {
            status.innerText = 'Error: ' + err.message;
            status.style.color = '#ff4444';
            alert('An unexpected error occurred: ' + err.message);
            console.error(err);
        }
    },

    async save() {
        console.log("Save profile triggered");
        const nameInput = document.getElementById('displayNameInput');
        const urlInput = document.getElementById('avatarUrlInput');
        const btn = document.getElementById('saveProfileBtn');

        if (!nameInput || !urlInput || !btn) {
            console.error("Required elements not found");
            return;
        }

        const name = nameInput.value.trim();
        const url = urlInput.value.trim();

        if (!name) {
            alert("Please enter a display name.");
            return;
        }

        console.log("💾 ATTEMPTING SAVE:", {
            id: this.profile.id,
            name: name,
            avatar_url: url
        });

        btn.classList.add('loading');
        btn.innerText = 'Saving Changes...';

        try {
            const { error } = await window.supabase
                .from('profiles')
                .update({
                    first_name: name,
                    avatar_url: url,
                    updated_at: new Date().toISOString()
                })
                .eq('id', this.profile.id);

            if (error) {
                console.error("Database error:", error);
                throw error;
            }

            // Success
            console.log("Profile updated successfully");
            this.profile.first_name = name;
            this.profile.avatar_url = url;
            
            // Sync with FriendsManager
            if (window.FriendsManager) {
                window.FriendsManager.profile = this.profile;
                window.FriendsManager.updateUserUI();
            }

            btn.innerText = 'Profile Updated!';
            btn.style.background = '#10b981';
            btn.style.color = '#fff';
            
            setTimeout(() => {
                btn.classList.remove('loading');
                btn.innerText = 'Save Changes';
                btn.style.background = '';
                btn.style.color = '';
            }, 2000);
        } catch (err) {
            console.error("Save failed:", err);
            alert("Error saving profile: " + err.message);
            btn.innerText = 'Save Changes';
            btn.classList.remove('loading');
        }
    }
};

window.updateProfile = () => SettingsController.save();

document.addEventListener('DOMContentLoaded', () => {
    // Initialize sidebar state
    if (localStorage.getItem('sidebarCollapsed') === 'true') {
        const sidebar = document.querySelector(".sidebar");
        if (sidebar) sidebar.classList.add("collapsed");
        const main = document.querySelector(".main");
        if (main) main.style.marginLeft = "84px";
    }

    setTimeout(() => {
        document.documentElement.classList.remove("init-collapsed");
        document.body.classList.remove("preload");
    }, 100);

    SettingsController.init();
});

