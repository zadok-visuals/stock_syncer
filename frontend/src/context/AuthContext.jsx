import React, { createContext, useState, useEffect, useCallback } from 'react';
import { loginCall, fetchProfileCall } from '../utils/api';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token') || null);
  // Start in the loading state only when there is a stored token to validate.
  // With no token there is nothing to wait for, so the login page renders
  // immediately rather than after a redundant loading pass.
  const [loading, setLoading] = useState(() => !!localStorage.getItem('token'));

  // Declared with useCallback above the effect that uses it: the effect
  // previously referenced `logout` before its `const` was initialised.
  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('token');
  }, []);

  useEffect(() => {
    // No token: `loading` already initialised to false, nothing to resolve.
    if (!token) return;

    let cancelled = false;

    fetchProfileCall(token)
      .then(data => {
        if (!cancelled) setUser(data.user);
      })
      .catch(err => {
        console.error(err);
        if (!cancelled) logout();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [token, logout]);

  const login = async (email, password) => {
    const data = await loginCall(email, password);
    localStorage.setItem('token', data.token);
    setUser(data.user);
    setToken(data.token);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
