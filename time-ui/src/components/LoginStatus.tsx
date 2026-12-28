import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';

const SLOW_LOGIN_MS = 3000;

/**
 * Explains the wait when a login is slow, usually because the API is starting
 * up. Rendered outside the routes so navigating doesn't restart the timer.
 */
const LoginStatus: React.FC = () => {
  const { loggingIn } = useAuth();
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    if (!loggingIn) return;
    const handle = setTimeout(() => setIsSlow(true), SLOW_LOGIN_MS);
    return () => {
      clearTimeout(handle);
      setIsSlow(false);
    };
  }, [loggingIn]);

  // The live region stays mounted so screen readers announce the message
  return (
    <div className='login-status' role='status'>
      {isSlow && (
        <div className='notice'>
          <span className='inline-spinner' aria-hidden='true' />
          <span>
            Still logging you in. The server may be starting up or your
            connection may be slow, so this can take a minute.
          </span>
        </div>
      )}
    </div>
  );
};

export default LoginStatus;
