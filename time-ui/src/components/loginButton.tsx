import React from 'react';
import { useAuth } from '../contexts/AuthContext';

const LoginButton: React.FC = () => {
  const { login, loggingIn } = useAuth();

  return (
    <button
      className='account-button'
      onClick={() => login()}
      disabled={loggingIn}
    >
      {loggingIn ? (
        <>
          <span className='inline-spinner' aria-hidden='true' />
          Logging in...
        </>
      ) : (
        'Log-in'
      )}
    </button>
  );
};

export default LoginButton;
