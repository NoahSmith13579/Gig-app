import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import LoginButton from './loginButton';
import LoginStatus from './LoginStatus';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { doRequest, RequestTimeoutError } from '../helpers/apiHelper';
import useGoogleClient from '../helpers/useGoogleClient';
import { toast } from 'react-toastify';

jest.mock('../helpers/apiHelper');
jest.mock('../helpers/useGoogleClient');

const token = [
  'header',
  btoa(JSON.stringify({ sub: '1', name: 'user', email: 'user@example.com' })),
  'signature',
].join('.');

const Greeting = () => <p>{useAuth().authState.email}</p>;

describe('login indicator', () => {
  let container: HTMLElement;
  let unmount: () => void;
  let resolveLogin: (response: any) => void;
  let rejectLogin: (err: Error) => void;

  const button = () => container.querySelector('button')!;
  const status = () => container.querySelector('[role=status]')!;

  beforeEach(() => {
    (global as any).IS_REACT_ACT_ENVIRONMENT = true;
    jest.useFakeTimers();
    sessionStorage.clear();
    (doRequest as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          resolveLogin = resolve;
          rejectLogin = reject;
        })
    );

    container = document.createElement('div');
    const root = createRoot(container);
    unmount = () => act(() => root.unmount());
    act(() =>
      root.render(
        <AuthProvider>
          <LoginButton />
          <Greeting />
          <LoginStatus />
        </AuthProvider>
      )
    );

    // Google's popup has closed and handed over an access token
    const onGoogleLogin = (useGoogleClient as jest.Mock).mock.calls[0][1];
    act(() => onGoogleLogin({ access_token: 'google-token' }));
  });

  afterEach(() => {
    unmount();
    jest.useRealTimers();
  });

  it('shows progress at once and explains a slow login', async () => {
    expect(button().disabled).toBe(true);
    expect(button().textContent).toBe('Logging in...');
    expect(status().textContent).toBe('');

    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(status().textContent).toContain('Still logging you in');

    await act(async () => resolveLogin({ success: true, content: token }));
    expect(container.textContent).toContain('user@example.com');
    expect(button().disabled).toBe(false);
    expect(status().textContent).toBe('');
  });

  it('says so when the login times out', async () => {
    const toastError = jest.spyOn(toast, 'error');
    await act(async () => rejectLogin(new RequestTimeoutError()));
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastError.mock.calls[0][0]).toContain('Login timed out');
    expect(button().disabled).toBe(false);
    toastError.mockRestore();
  });

  it('lets the user try again after a failure', async () => {
    await act(async () => rejectLogin(new Error('Failed to fetch')));
    expect(button().disabled).toBe(false);
    expect(button().textContent).toBe('Log-in');

    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(status().textContent).toBe('');
  });
});
