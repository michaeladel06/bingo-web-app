const SUPABASE_URL = "https://ljmqbsmpfmzzhrilctgv.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_T6YP3iD2z1ZmYjVrWvvWLA_Kmfkj8EH";

// Initialize the Supabase client
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Export to window for global access
window.supabase = supabaseClient;

// --- Mock Auth & DB Layer for Local Guest Mode ---
const originalGetUser = window.supabase.auth.getUser;
window.supabase.auth.getUser = async function() {
    const localGuest = localStorage.getItem('bingo_local_guest');
    if (localGuest) {
        return { data: { user: JSON.parse(localGuest) }, error: null };
    }
    return originalGetUser.apply(window.supabase.auth);
};

const originalGetSession = window.supabase.auth.getSession;
window.supabase.auth.getSession = async function() {
    const localGuest = localStorage.getItem('bingo_local_guest');
    if (localGuest) {
        return { data: { session: { user: JSON.parse(localGuest) } }, error: null };
    }
    return originalGetSession.apply(window.supabase.auth);
};

// Mock the 'from()' method for DB operations
const originalFrom = window.supabase.from;
window.supabase.from = function(table) {
    const isGuest = !!localStorage.getItem('bingo_local_guest');
    if (!isGuest || (table !== 'watchlist' && table !== 'profiles')) {
        return originalFrom.apply(window.supabase, [table]);
    }

    // Return a Mocked Supabase Query Builder
    return {
        _filter: {},
        _data: JSON.parse(localStorage.getItem(`bingo_local_${table}`) || '[]'),

        select(cols) { return this; },
        match(obj) { this._filter = obj; return this; },
        eq(col, val) { this._filter[col] = val; return this; },
        order(col, opts) {
            this._data.sort((a, b) => opts.ascending ? (a[col] > b[col] ? 1 : -1) : (a[col] < b[col] ? 1 : -1));
            return this;
        },
        maybeSingle() {
            const item = this._data.find(i => Object.keys(this._filter).every(k => i[k] == this._filter[k]));
            return Promise.resolve({ data: item || null, error: null });
        },
        single() {
            const item = this._data.find(i => Object.keys(this._filter).every(k => i[k] == this._filter[k]));
            return Promise.resolve({ data: item || null, error: null });
        },
        async insert(item) {
            const newItem = { id: Date.now(), created_at: new Date().toISOString(), ...item };
            this._data.push(newItem);
            localStorage.setItem(`bingo_local_${table}`, JSON.stringify(this._data));
            return { data: newItem, error: null, select: () => ({ single: () => Promise.resolve({ data: newItem, error: null }) }) };
        },
        async delete() {
            const newData = this._data.filter(i => !Object.keys(this._filter).every(k => i[k] == this._filter[k]));
            localStorage.setItem(`bingo_local_${table}`, JSON.stringify(newData));
            return { error: null };
        },
        async update(updates) {
            this._data.forEach(i => {
                if (Object.keys(this._filter).every(k => i[k] == this._filter[k])) {
                    Object.assign(i, updates);
                }
            });
            localStorage.setItem(`bingo_local_${table}`, JSON.stringify(this._data));
            return { error: null };
        },
        // Support for chainable .then() or final await
        then(resolve) {
            resolve({ data: this._data.filter(i => Object.keys(this._filter).every(k => i[k] == this._filter[k])), error: null });
        }
    };
};
// ---------------------------------------------

