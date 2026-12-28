import { doRequest, RequestTimeoutError } from './apiHelper';
import { loadAuthState, saveAuthState } from './authStorage';

const makeToken = (secondsFromNow: number) =>
  ['header', btoa(JSON.stringify({ exp: Date.now() / 1000 + secondsFromNow })), 'signature'].join('.');

const logIn = (token: string) =>
  saveAuthState({
    userid: 'user-1',
    email: 'user@example.com',
    name: 'user',
    loggedIn: true,
    isAnonymous: false,
    token,
  });

describe('authenticated requests', () => {
  const originalFetch = global.fetch;
  const originalHeaders = global.Headers;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    fetchMock = jest.fn(async () => ({
      status: 200,
      json: async () => ({ success: true, content: [] }),
    }));
    global.fetch = fetchMock as any;
    // jsdom has no Headers
    global.Headers = Map as any;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    global.Headers = originalHeaders;
  });

  it('sends the login token with project requests', async () => {
    const token = makeToken(60);
    logIn(token);

    await doRequest('/api/projects', {});

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].headers.get('Authorization')).toBe(
      `Bearer ${token}`
    );
  });

  it('aborts a request that exceeds its time limit', async () => {
    fetchMock.mockImplementation(
      (_url, { signal }) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(new Error('Aborted')))
        )
    );

    await expect(
      doRequest('/api/auth/google', { method: 'POST', timeoutMs: 10 })
    ).rejects.toBeInstanceOf(RequestTimeoutError);
  });

  it('keeps projects local when there is no login', async () => {
    await doRequest('/api/projects', {});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails instead of saving locally when the login expires mid-session', async () => {
    logIn(makeToken(-60));
    fetchMock.mockResolvedValue({ status: 401, statusText: 'Unauthorized' });

    await expect(
      doRequest('/api/projects', { method: 'POST', body: { name: 'Garden' } })
    ).rejects.toThrow('status 401');
    expect(localStorage.length).toBe(0);
  });

  it('discards an expired login on page load', () => {
    logIn(makeToken(-60));
    expect(loadAuthState().isAnonymous).toBe(true);
    expect(sessionStorage.length).toBe(0);
  });

  it('does not leave the token in localStorage', () => {
    logIn(makeToken(60));
    expect(localStorage.length).toBe(0);
  });
});
