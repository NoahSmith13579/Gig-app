/**
 * Persists the login for the lifetime of the browser tab. sessionStorage is
 * used rather than localStorage so tokens aren't left behind on the device
 * after the tab is closed.
 */
const AUTH_STORAGE_KEY = 'authState';

interface AuthState {
  userid: string | null;
  email: string | null;
  name: string | null;
  loggedIn: boolean;
  token: string | null;
  isAnonymous: boolean;
}

const getInitialAnonymousState = (): AuthState => ({
  userid: 'anonymous',
  loggedIn: false,
  email: null,
  name: 'Anonymous User',
  token: null,
  isAnonymous: true,
});

const getTokenExpiry = (token: string): number => {
  const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(window.atob(payload)).exp;
};

/** Returns the current login, or the anonymous state if there is none. */
const readAuthState = (): AuthState => {
  try {
    const stored = window.sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (stored) return JSON.parse(stored);
  } catch (err) {
    // Unreadable state is treated as not logged in
  }
  return getInitialAnonymousState();
};

/**
 * Returns the login to start the app with, discarding it if it has expired.
 * Only for page load: a login that expires later must fail with an error, not
 * silently switch to saving projects in the browser.
 */
const loadAuthState = (): AuthState => {
  const state = readAuthState();
  try {
    if (!state.token || getTokenExpiry(state.token) > Date.now() / 1000) {
      return state;
    }
  } catch (err) {
    // An unreadable token is as good as expired
  }
  window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
  return getInitialAnonymousState();
};

const saveAuthState = (state: AuthState): void => {
  window.sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(state));
};

/** Older versions kept the login, including its token, in localStorage. */
const removeLegacyAuthState = (): void => {
  window.localStorage.removeItem(AUTH_STORAGE_KEY);
};

export {
  getInitialAnonymousState,
  loadAuthState,
  readAuthState,
  removeLegacyAuthState,
  saveAuthState,
};
export type { AuthState };
