/* Auth logic - Supabase Integration */

const SESSION_KEY = 'bingoSession';

/* ---------- helpers ---------- */

function showFieldError(id, msg) {
  const el = document.getElementById(id);
  if (el) {
    el.textContent = msg;
  }
  const inputId = id.replace(/Error$/, '');
  const input = document.getElementById(inputId);
  if (input) input.classList.add('error');
}

function clearFieldError(id) {
  const el = document.getElementById(id);
  if (el) el.textContent = '';
  const inputId = id.replace(/Error$/, '');
  const input = document.getElementById(inputId);
  if (input) input.classList.remove('error');
}

function clearAllErrors() {
  document.querySelectorAll('.form-error').forEach(e => e.textContent = '');
  document.querySelectorAll('.form-input').forEach(i => i.classList.remove('error'));
}

function setPasswordStrength(pw) {
  const bars = document.querySelectorAll('.strength-bar');
  const label = document.querySelector('.strength-label');
  if (!bars.length || !label) return;

  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) score++;

  const levels = ['', 'weak', 'medium', 'medium', 'strong'];
  const cls = levels[Math.min(score, 3)];

  bars.forEach((b, i) => {
    b.classList.remove('active', 'weak', 'medium', 'strong');
    if (i < score) {
      b.classList.add('active', cls);
    }
  });

  label.textContent = cls ? cls.charAt(0).toUpperCase() + cls.slice(1) : '';
  label.className = 'strength-label' + (cls ? ' ' + cls : '');
}

/* ---------- password visibility toggle ---------- */

window.togglePassword = function(fieldId, btn) {
  const input = document.getElementById(fieldId);
  if (!input) return;
  const isPassword = input.type === 'password';
  input.type = isPassword ? 'text' : 'password';
  const eyeOpen = btn.querySelector('.eye-open');
  const eyeClosed = btn.querySelector('.eye-closed');
  if (eyeOpen && eyeClosed) {
    eyeOpen.style.display = isPassword ? 'none' : 'block';
    eyeClosed.style.display = isPassword ? 'block' : 'none';
  }
};

/* ---------- Social / Guest login ---------- */

window.socialLogin = async function(provider) {
  if (provider === 'guest') {
    // For guest, we could use anonymous sign-in if enabled in Supabase, 
    // but for now let's just simulate it as before or use a dummy email.
    // Supabase Anonymous sign-in:
    const { data, error } = await window.supabase.auth.signInAnonymously();
    if (error) {
       console.error("Guest login error:", error.message);
       if (error.message.includes("disabled")) {
         const useLocal = confirm("Guest sign-in is currently disabled in the backend. Would you like to continue in 'Local Guest Mode'? (Your watchlist will be saved to this browser only).");
         if (useLocal) {
            const guestUser = {
                id: 'guest_' + Math.random().toString(36).substr(2, 9),
                email: 'guest@bingo.local',
                is_anonymous: true,
                user_metadata: { full_name: 'Guest User', avatar_url: 'https://api.dicebear.com/7.x/bottts-neutral/svg?seed=Guest' }
            };
            localStorage.setItem('bingo_local_guest', JSON.stringify(guestUser));
            window.location.href = 'index.html';
            return;
         }
       } else {
         alert("Error signing in as guest: " + error.message);
       }
       return;
    }
    // Clear local guest if real login succeeds
    localStorage.removeItem('bingo_local_guest');
    window.location.href = 'index.html';
    return;
  }
  
  // Example for Google:
  // await window.supabase.auth.signInWithOAuth({ provider: 'google' });
};

/* ---------- SIGN IN ---------- */

function initSignIn() {
  const form = document.getElementById('SignInForm');
  if (!form) return;

  const msg = new URLSearchParams(window.location.search).get('msg');
  if (msg === 'created') {
    const card = form.closest('.auth-card');
    if (card) {
      const banner = document.createElement('div');
      banner.className = 'auth-banner success';
      banner.textContent = 'Account created! Please sign in.';
      card.prepend(banner);
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAllErrors();

    const email = document.getElementById('email').value.trim().toLowerCase();
    const password = document.getElementById('password').value;
    let valid = true;

    if (!email) {
      showFieldError('emailError', 'Email is required');
      valid = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showFieldError('emailError', 'Enter a valid email');
      valid = false;
    }

    if (!password) {
      showFieldError('passwordError', 'Password is required');
      valid = false;
    }

    if (!valid) return;

    const btn = document.getElementById('signInBtn');
    btn.classList.add('loading');
    btn.disabled = true;

    const { data, error } = await window.supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      btn.classList.remove('loading');
      btn.disabled = false;
      if (error.message.includes('Invalid login credentials')) {
        showFieldError('passwordError', 'Incorrect email or password');
      } else {
        showFieldError('emailError', error.message);
      }
      return;
    }

    btn.classList.remove('loading');
    btn.disabled = false;
    window.location.href = 'index.html';
  });

  document.getElementById('email').addEventListener('input', () => clearFieldError('emailError'));
  document.getElementById('password').addEventListener('input', () => clearFieldError('passwordError'));
}

/* ---------- SIGN UP ---------- */

function initSignUp() {
  const form = document.getElementById('SignUpForm');
  if (!form) return;

  const pwInput = document.getElementById('password');
  const pwStrength = document.getElementById('passwordStrength');

  if (pwInput && pwStrength) {
    pwInput.addEventListener('input', function () {
      setPasswordStrength(this.value);
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAllErrors();

    const firstName = document.getElementById('firstName').value.trim();
    const lastName = document.getElementById('lastName').value.trim();
    const email = document.getElementById('email').value.trim().toLowerCase();
    const password = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirmPassword').value;

    let valid = true;

    if (!firstName) {
      showFieldError('firstNameError', 'Required');
      valid = false;
    }
    if (!lastName) {
      showFieldError('lastNameError', 'Required');
      valid = false;
    }

    if (!email) {
      showFieldError('emailError', 'Email is required');
      valid = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showFieldError('emailError', 'Enter a valid email');
      valid = false;
    }

    if (!password) {
      showFieldError('passwordError', 'Password is required');
      valid = false;
    } else if (password.length < 6) {
      showFieldError('passwordError', 'Must be at least 6 characters');
      valid = false;
    }

    if (!confirmPassword) {
      showFieldError('confirmPasswordError', 'Please confirm your password');
      valid = false;
    } else if (password !== confirmPassword) {
      showFieldError('confirmPasswordError', 'Passwords do not match');
      valid = false;
    }

    if (!valid) return;

    const btn = document.getElementById('signUpBtn');
    btn.classList.add('loading');
    btn.disabled = true;

    const { data, error } = await window.supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          first_name: firstName,
          last_name: lastName,
        }
      }
    });

    if (error) {
      btn.classList.remove('loading');
      btn.disabled = false;
      showFieldError('emailError', error.message);
      return;
    }

    btn.classList.remove('loading');
    btn.disabled = false;

    // Supabase might require email confirmation depending on settings
    // If it's disabled, they are logged in. If enabled, show a message.
    if (data.user && data.session) {
      window.location.href = 'index.html';
    } else {
      window.location.href = 'signin.html?msg=created';
    }
  });

  ['firstName', 'lastName', 'email', 'password', 'confirmPassword'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', () => clearFieldError(id + 'Error'));
  });
}

/* ---------- init ---------- */

document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => document.body.classList.remove('preload'), 100);

  if (document.getElementById('SignInForm')) initSignIn();
  if (document.getElementById('SignUpForm')) initSignUp();
});


