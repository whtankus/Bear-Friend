import { createClient } from '@supabase/supabase-js';

// This is the same Cute Bunny Supabase project. The publishable key is intended
// for browser clients; authorization is enforced by Supabase Auth and RLS.
const SUPABASE_URL = 'https://mlwaawclbciagypwggxx.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_1jf0qfc3WsrZORazsfiybw_KcYfCJF0';

export class AccountManager {
  constructor({ onAuthenticated, onSignedOut } = {}) {
    this.client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    this.onAuthenticated = onAuthenticated;
    this.onSignedOut = onSignedOut;
    this.profile = null;
    this.mode = 'login';
    this.root = document.getElementById('auth-screen');
    this.form = document.getElementById('auth-form');
    this.submit = document.getElementById('auth-submit');
    this.status = document.getElementById('auth-status');
    this._submit = (event) => { void this._handleSubmit(event); };
    this._switch = () => this.setMode(this.mode === 'login' ? 'register' : 'login');
    this._signOut = () => { void this.signOut(); };
    this.form?.addEventListener('submit', this._submit);
    document.getElementById('auth-switch')?.addEventListener('click', this._switch);
    document.getElementById('sign-out')?.addEventListener('click', this._signOut);
    this.setMode('login');
  }

  setStatus(message, isError = false) {
    if (!this.status) return;
    this.status.textContent = message || '';
    this.status.dataset.state = isError ? 'error' : 'normal';
  }

  setMode(mode) {
    this.mode = mode === 'register' ? 'register' : 'login';
    const registering = this.mode === 'register';
    const identifier = document.getElementById('auth-identifier-field');
    const email = document.getElementById('auth-email-field');
    const username = document.getElementById('auth-username-field');
    const display = document.getElementById('auth-display-field');
    if (identifier) identifier.hidden = registering;
    if (email) email.hidden = !registering;
    if (username) username.hidden = !registering;
    if (display) display.hidden = !registering;
    const identifierInput = document.getElementById('auth-identifier');
    const emailInput = document.getElementById('auth-email');
    const usernameInput = document.getElementById('auth-username');
    const displayInput = document.getElementById('auth-display');
    const passwordInput = document.getElementById('auth-password');
    if (identifierInput) identifierInput.required = !registering;
    if (emailInput) emailInput.required = registering;
    if (usernameInput) usernameInput.required = registering;
    if (displayInput) displayInput.required = registering;
    if (passwordInput) passwordInput.autocomplete = registering ? 'new-password' : 'current-password';
    const title = document.getElementById('auth-title');
    const intro = document.getElementById('auth-intro');
    if (title) title.textContent = registering ? 'Create your little world' : 'Welcome back';
    if (intro) intro.textContent = registering
      ? 'Use your Cute Bunny account details to begin.'
      : 'Sign in with the same account you use in Cute Bunny.';
    if (this.submit) this.submit.textContent = registering ? 'Create account' : 'Enter Bear-Friend';
    const toggle = document.getElementById('auth-switch');
    if (toggle) toggle.textContent = registering ? 'Already have an account? Sign in' : 'New here? Create an account';
    this.setStatus('');
  }

  async initialize() {
    this.root.hidden = true;
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    if (!data.session) {
      this.showLogin();
      return;
    }
    const { data: userData, error: userError } = await this.client.auth.getUser();
    if (userError || !userData.user) {
      await this.client.auth.signOut();
      this.showLogin();
      return;
    }
    await this.activate(userData.user);
  }

  showLogin(message = '') {
    this.root.hidden = false;
    document.getElementById('loading-screen')?.classList.add('is-ready');
    this.setStatus(message);
  }

  async activate(user) {
    const userId = user.id;
    const { data: profile, error } = await this.client
      .from('profiles')
      .select('id,username,display_name,theme,mascot,login_streak,best_login_streak,last_login_date,streak_timezone')
      .eq('id', userId)
      .single();
    if (error) throw error;

    // Use the same timezone-aware streak RPC as Cute Bunny. It is idempotent
    // within the account's local calendar day and never trusts a client count.
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const { data: streakResult, error: streakError } = await this.client.rpc(
      'record_login_streak_for_timezone',
      { p_timezone: timezone, p_legacy_count: 0, p_legacy_date: null }
    );
    if (streakError) console.warn('Cute Bunny streak could not refresh:', streakError.message);

    const [
      { data: hearts, error: heartError },
      { data: garden, error: gardenError },
      { data: cloudSave, error: saveError },
    ] = await Promise.all([
      this.client.from('profile_heart_totals').select('heart_count').eq('user_id', userId).maybeSingle(),
      this.client.from('profile_garden_collections').select('owned,petal_points').eq('user_id', userId).maybeSingle(),
      this.client.from('bear_friend_game_saves').select('save_data,revision').eq('user_id', userId).maybeSingle(),
    ]);
    if (heartError) console.warn('Cute Bunny heart total could not load:', heartError.message);
    if (gardenError) console.warn('Cute Bunny garden collection could not load:', gardenError.message);
    if (saveError) console.warn('Bear-Friend cloud save could not load:', saveError.message);

    const streak = Array.isArray(streakResult) ? streakResult[0] : streakResult;
    this.profile = {
      ...profile,
      login_streak: Number(streak?.login_streak ?? profile.login_streak) || 0,
      best_login_streak: Number(streak?.best_login_streak ?? profile.best_login_streak ?? streak?.login_streak ?? profile.login_streak) || 0,
      last_login_date: streak?.last_login_date ?? profile.last_login_date,
      streak_timezone: streak?.streak_timezone ?? profile.streak_timezone,
      heart_count: Math.max(0, Number(hearts?.heart_count) || 0),
      cloudSave: cloudSave && typeof cloudSave.save_data === 'object'
        ? { save_data: cloudSave.save_data, revision: Number(cloudSave.revision) || 0 }
        : null,
      garden_flower_count: Math.min(7, Math.max(
        Number(streak?.login_streak ?? profile.login_streak) || 0,
        Number(streak?.best_login_streak ?? profile.best_login_streak) || 0
      )),
      garden_item_count: Array.isArray(garden?.owned) ? garden.owned.length : 0,
      petal_points: Math.max(0, Number(garden?.petal_points) || 0),
    };

    this.root.hidden = true;
    const signOut = document.getElementById('sign-out');
    if (signOut) signOut.hidden = false;
    if (typeof this.onAuthenticated === 'function') {
      this.onAuthenticated({ client: this.client, user, profile: this.profile, account: this });
    }
  }

  async _handleSubmit(event) {
    event.preventDefault();
    if (!this.form || this.submit?.disabled) return;
    this.setStatus('');
    this.submit.disabled = true;
    const previousLabel = this.submit.textContent;
    this.submit.textContent = 'One moment…';
    try {
      const password = document.getElementById('auth-password').value;
      if (this.mode === 'register') {
        const email = document.getElementById('auth-email').value.trim();
        const username = document.getElementById('auth-username').value.trim().toLowerCase();
        const displayName = document.getElementById('auth-display').value.trim();
        if (!/^[a-z0-9_]{3,24}$/.test(username)) throw new Error('Username must be 3–24 letters, numbers, or underscores.');
        if (!displayName || displayName.length > 60) throw new Error('Enter a display name (up to 60 characters).');
        const { data, error } = await this.client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: new URL('./', window.location.href).toString(),
            data: { username, display_name: displayName },
          },
        });
        if (error) throw error;
        if (!data.session) {
          this.setStatus('Check your email to confirm your Cute Bunny account, then return here to sign in.');
          return;
        }
        await this.activate(data.user);
      } else {
        const identifier = document.getElementById('auth-identifier').value.trim();
        if (identifier.includes('@')) {
          const { data, error } = await this.client.auth.signInWithPassword({ email: identifier, password });
          if (error) throw error;
          await this.activate(data.user);
        } else {
          const { data, error } = await this.client.functions.invoke('username-login', {
            body: { identifier, password },
          });
          if (error) throw new Error('Username sign-in is unavailable. Try your email address instead.');
          if (data?.error) throw new Error(data.error);
          const { data: sessionData, error: sessionError } = await this.client.auth.setSession({
            access_token: data.access_token,
            refresh_token: data.refresh_token,
          });
          if (sessionError) throw sessionError;
          await this.activate(sessionData.user);
        }
      }
    } catch (error) {
      console.error('Bear-Friend account sign-in failed:', error);
      this.setStatus(error?.message || 'Could not sign in. Please try again.', true);
    } finally {
      this.submit.disabled = false;
      this.submit.textContent = previousLabel;
    }
  }

  async signOut() {
    const { error } = await this.client.auth.signOut();
    if (error) {
      this.setStatus(error.message, true);
      return;
    }
    if (typeof this.onSignedOut === 'function') this.onSignedOut();
    else window.location.reload();
  }

  dispose() {
    this.form?.removeEventListener('submit', this._submit);
    document.getElementById('auth-switch')?.removeEventListener('click', this._switch);
    document.getElementById('sign-out')?.removeEventListener('click', this._signOut);
  }
}
