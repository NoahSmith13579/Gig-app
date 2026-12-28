/* eslint-disable react-hooks/exhaustive-deps */
import React from 'react';
import { doRequest, RequestTimeoutError } from '../helpers/apiHelper';
import makeLog from '../helpers/makeLog';
import {
  getInitialAnonymousState,
  loadAuthState,
  removeLegacyAuthState,
  saveAuthState,
} from '../helpers/authStorage';
import type { AuthState } from '../helpers/authStorage';
import { decodeJwt } from '../helpers/tokenHelper';
import useGoogleClient from '../helpers/useGoogleClient';
import { toast } from 'react-toastify';

var GOOGLE_CLIENT_ID = process.env.REACT_APP_GOOGLE_OAUTH_CLIENT_ID as string;

interface AuthContextContainer {
  authState: AuthState;
  /** True while the API is verifying a Google login. */
  loggingIn: boolean;
  login(): Promise<string>;
  logout(clearLocalData?: boolean): void;
  useAnonymous(): void;
}

interface AuthProviderProps {
  children: React.ReactNode;
}

const getUnauthstate = (): AuthState => ({
  userid: null,
  loggedIn: false,
  email: null,
  name: null,
  token: null,
  isAnonymous: false,
});

const AuthContext = React.createContext<AuthContextContainer>({
  authState: getUnauthstate(),
  loggingIn: false,
  login: async () => 'default',
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  logout: () => {},
  // eslint-disable-next-line @typescript-eslint/no-empty-function
  useAnonymous: () => {},
});

const REFRESH_TIMEOUT = 2 * 60 * 1000;
// Long enough for the API to start up from idle
const LOGIN_TIMEOUT = 90 * 1000;

const useAuth = (): AuthContextContainer => React.useContext(AuthContext);

const { log, debug, error } = makeLog('auth');

const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [authState, setState] = React.useState<AuthState>(loadAuthState);
  const [loggingIn, setLoggingIn] = React.useState(false);
  // Always holds the latest state, for callbacks that outlive a render
  const latestAuthState = React.useRef(authState);

  const setAuthState = (newState: AuthState) => {
    latestAuthState.current = newState;
    saveAuthState(newState);
    setState(newState);
  };

  React.useEffect(() => {
    removeLegacyAuthState();
    const handle = setInterval(() => handleRefresh(), REFRESH_TIMEOUT);
    return () => clearInterval(handle);
  }, []);

  const handleRefresh = async () => {
    const { loggedIn, token } = latestAuthState.current;
    if (!loggedIn || !token) {
      return;
    }

    debug('Refreshing token');

    // The user may log out, or in as someone else, while this is in progress
    const isStale = () => latestAuthState.current.token !== token;

    try {
      const resp = await doRequest<string>('/api/auth/renew', {
        method: 'POST',
      });
      if (isStale()) return;
      setAuthState({ ...latestAuthState.current, token: resp.content });
    } catch (err) {
      if (isStale()) return;
      error(String(err));
      toast.error(
        'Unable to stay logged in. Please re-enter your credentials.',
        { toastId: 'doRequestError' }
      );
      logout();
    }
  };

  const handleLogin = async (creds: any) => {
    log('Getting user-info...');

    const response = await doRequest<string>('/api/auth/google', {
      body: JSON.stringify(creds),
      method: 'POST',
      timeoutMs: LOGIN_TIMEOUT,
    });

    if (!response.success || !response.content) {
      console.error('Get userinfo failed');
      setAuthState(getUnauthstate());
      return response.message;
    }

    const content = response.content;
    const payload = decodeJwt(content as string);

    const { sub: userid, name, email } = payload;

    const newState: AuthState = {
      userid,
      name,
      email,
      token: content,
      loggedIn: true,
      isAnonymous: false,
    };
    setAuthState(newState);
    return 'Success!';
  };

  const doGoogleLogin = (input: any) => {
    log('logging in');
    setLoggingIn(true);
    toast.dismiss('loginTimeout');
    handleLogin(input.access_token)
      .catch((err) => {
        error(String(err));
        if (err instanceof RequestTimeoutError) {
          // Stays until dismissed, as the user may have looked away by now
          toast.error(
            'Login timed out because the server took too long to respond. Please check your connection and try again.',
            { toastId: 'loginTimeout', autoClose: false }
          );
          return;
        }
        toast.error('Unable to log in. Please try again.', {
          toastId: 'loginError',
        });
      })
      .finally(() => setLoggingIn(false));
  };

  useGoogleClient(GOOGLE_CLIENT_ID, doGoogleLogin);

  const login = async (): Promise<string> => {
    const gclient = (window as any).gclient;
    if (!gclient) {
      // Google's script is still downloading, or was blocked
      toast.info('Google login is still loading. Please try again shortly.', {
        toastId: 'loginNotReady',
      });
      return '';
    }
    gclient.requestAccessToken({});
    return '';
  };

  const logout = (clearLocalData: boolean = false) => {
    if (clearLocalData) {
      localStorage.removeItem('anonymous_projects');
    }
    // Return to anonymous mode instead of fully logged out
    setAuthState(getInitialAnonymousState());
    toast.error('Logged out...', { toastId: 'LoggedOut' });
  };

  const useAnonymous = () => {
    log('Using app in anonymous mode with local storage');
    setAuthState(getInitialAnonymousState());
  };

  return (
    <AuthContext.Provider
      value={{ authState, loggingIn, login: login, logout, useAnonymous }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export { useAuth, getUnauthstate, AuthContext, AuthProvider };
export type { AuthState, AuthContextContainer };
