import './style.css';
import { Game } from './core/Game.js';
import { createOnlineClient } from './services/OnlineService.js';

// The account gate is the entry point. The game is not constructed until a
// valid Supabase session exists.
function showFatalError(err, message) {
  console.error(err);
  const el = document.getElementById('err');
  if (!el) return;
  el.textContent = message || 'Bear-Friend could not start. Your browser may not support WebGL; try another browser or reload.';
  el.style.display = 'flex';
}

const gate = document.getElementById('auth-gate');
const form = document.getElementById('startup-auth-form');
const emailInput = document.getElementById('startup-email');
const passwordInput = document.getElementById('startup-password');
const usernameInput = document.getElementById('startup-username');
const usernameWrap = document.getElementById('startup-username-wrap');
const message = document.getElementById('startup-auth-message');
const submit = document.getElementById('startup-submit');
const loginTab = document.getElementById('auth-tab-login');
const signupTab = document.getElementById('auth-tab-signup');

let client = null;
let game = null;
let mode = 'login';
let launching = false;

function setMessage(text, isError = false) {
  message.textContent = text;
  message.dataset.error = isError ? 'true' : 'false';
}

function setMode(next) {
  mode = next;
  const signup = mode === 'signup';
  usernameWrap.hidden = !signup;
  usernameInput.required = signup;
  passwordInput.autocomplete = signup ? 'new-password' : 'current-password';
  submit.textContent = signup ? 'Create account and enter' : 'Log in and enter';
  loginTab.classList.toggle('active', !signup);
  signupTab.classList.toggle('active', signup);
  setMessage('');
}

function showGate() {
  document.body.classList.remove('game-ready');
  gate.hidden = false;
  setMode('login');
  passwordInput.value = '';
}

function stopGame() {
  if (game) game.dispose();
  game = null;
  showGate();
}

async function launchGame() {
  if (launching || game || !client) return;
  launching = true;
  submit.disabled = true;
  setMessage('Preparing your world…');
  try {
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (!data.session) throw new Error('Please log in to continue.');
    game = new Game({
      onlineClient: client,
      onFatalError: showFatalError,
    });
    await game.online.ready;
    if (!game.online.user) throw new Error(game.online.message || 'We could not load your player profile.');
    gate.hidden = true;
    document.body.classList.add('game-ready');
    game.start();
  } catch (error) {
    if (game) game.dispose();
    game = null;
    setMessage(error?.message || 'Unable to open Bear-Friend. Please try again.', true);
  } finally {
    launching = false;
    submit.disabled = false;
  }
}

loginTab?.addEventListener('click', () => setMode('login'));
signupTab?.addEventListener('click', () => setMode('signup'));

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!client || launching) return;
  submit.disabled = true;
  setMessage(mode === 'signup' ? 'Creating your account…' : 'Signing you in…');
  try {
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    if (mode === 'signup') {
      const username = usernameInput.value.trim().toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(username)) {
        throw new Error('Username must be 3–20 characters using letters, numbers or underscores.');
      }
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
          data: { username, display_name: username },
          emailRedirectTo: globalThis.location.href.split('#')[0],
        },
      });
      if (error) throw error;
      if (!data.session) {
        setMessage('Account created. Check your email to confirm it, then log in here.');
        setMode('login');
        emailInput.value = email;
        return;
      }
    } else {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
    await launchGame();
  } catch (error) {
    setMessage(error?.message || 'Authentication failed. Please try again.', true);
  } finally {
    submit.disabled = false;
  }
});

async function boot() {
  try {
    client = createOnlineClient();
    client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' && game) stopGame();
      // Supabase invokes auth callbacks while holding its internal auth lock.
      // Defer game startup so it can safely read the persisted session.
      if (session && !game) Promise.resolve().then(() => launchGame());
    });
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (data.session) await launchGame();
    else {
      showGate();
      emailInput.focus();
    }
  } catch (error) {
    showGate();
    setMessage(error?.message || 'Online sign-in is unavailable. Check your connection and reload.', true);
  }
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => { if (game) game.dispose(); });
}

if (gate && form && loginTab && signupTab && submit) {
  void boot();
} else {
  // Preserve the minimal embedded/test harness path, which intentionally omits
  // the account-gate markup and verifies WebGL startup error handling.
  try {
    game = new Game({ onFatalError: showFatalError });
    game.start();
  } catch (error) {
    showFatalError(error);
  }
}
