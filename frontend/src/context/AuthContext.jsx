import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  apiRequest,
  setInMemoryToken,
  setUnauthorizedHandler,
} from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // Strictly in-memory state: browser refresh resets user & token to null.
  const [user, setUser] = useState(null);
  const [accessToken, setAccessToken] = useState(null);

  const logout = useCallback(() => {
    setInMemoryToken(null);
    setAccessToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
  }, [logout]);

  const login = async (email, password) => {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setInMemoryToken(data.accessToken);
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  };

  const signup = async (name, email, password) => {
    const data = await apiRequest('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    setInMemoryToken(data.accessToken);
    setAccessToken(data.accessToken);
    setUser(data.user);
    return data.user;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        isAuthenticated: Boolean(user && accessToken),
        isAdmin: user?.role === 'ADMIN',
        login,
        signup,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
