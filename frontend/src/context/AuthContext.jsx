import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('token'));
  const [loading, setLoading] = useState(true);

  // Set default header if token exists
  if (token) {
    axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    delete axios.defaults.headers.common['Authorization'];
  }

  useEffect(() => {
    const loadUser = async () => {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const res = await axios.get('/api/auth/profile');
        if (res.data.success) {
          setUser(res.data.user);
        } else {
          logout();
        }
      } catch (err) {
        console.error('Failed to load user profile', err);
        logout();
      } finally {
        setLoading(false);
      }
    };

    loadUser();
  }, [token]);

  const formatAuthError = (err, fallback) => {
    if (err?.response?.data?.message) return err.response.data.message;
    if (!err?.response) {
      return 'Could not reach server (may be waking up). Please wait 10–15s and try again.';
    }
    return `${fallback} (HTTP ${err.response.status})`;
  };

  const login = async (email, password, turnstileToken = '') => {
    try {
      const res = await axios.post('/api/auth/login', { email, password, turnstileToken }, { timeout: 25000 });
      if (res.data.success) {
        localStorage.setItem('token', res.data.token);
        setToken(res.data.token);
        setUser(res.data.user);
        return { success: true };
      }
      return { success: false, message: res.data?.message || 'Login failed. Please verify credentials.' };
    } catch (err) {
      return {
        success: false,
        message: formatAuthError(err, 'Login failed. Please verify credentials.'),
      };
    }
  };

  const register = async (formData) => {
    try {
      const res = await axios.post('/api/auth/register', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        timeout: 30000,
      });
      if (res.data.success) {
        localStorage.setItem('token', res.data.token);
        setToken(res.data.token);
        setUser(res.data.user);
        return { success: true };
      }
      return { success: false, message: res.data?.message || 'Registration failed. Check inputs.' };
    } catch (err) {
      return {
        success: false,
        message: formatAuthError(err, 'Registration failed. Check inputs.'),
      };
    }
  };

  const loginWithGoogle = async (googleToken) => {
    const attempt = () => axios.post('/api/auth/google', { token: googleToken }, { timeout: 25000 });
    try {
      let res;
      try {
        res = await attempt();
      } catch (firstErr) {
        // Retry once if Render free tier was waking up or returned transient 502/503
        const status = firstErr?.response?.status;
        if (!firstErr?.response || status === 502 || status === 503 || status === 504) {
          await new Promise((r) => setTimeout(r, 2500));
          res = await attempt();
        } else {
          throw firstErr;
        }
      }
      if (res.data.success) {
        localStorage.setItem('token', res.data.token);
        setToken(res.data.token);
        setUser(res.data.user);
        return { success: true };
      }
      return { success: false, message: res.data?.message || 'Google authentication failed.' };
    } catch (err) {
      return {
        success: false,
        message: formatAuthError(err, 'Google authentication failed.'),
      };
    }
  };

  const clearSessionLocal = () => {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
    delete axios.defaults.headers.common['Authorization'];
  };

  const updateSessionToken = (nextToken) => {
    if (!nextToken) return;
    localStorage.setItem('token', nextToken);
    setToken(nextToken);
    axios.defaults.headers.common['Authorization'] = `Bearer ${nextToken}`;
  };

  const logout = () => {
    const activeToken = token || localStorage.getItem('token');
    if (activeToken) {
      // Server-side tokenVersion bump revokes this JWT immediately across all devices
      axios.post('/api/auth/logout', {}, {
        headers: { Authorization: `Bearer ${activeToken}` },
        timeout: 6000,
      }).catch(() => {});
    }
    clearSessionLocal();
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, loginWithGoogle, logout, clearSessionLocal, updateSessionToken, setUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
