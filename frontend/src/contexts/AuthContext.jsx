import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authAPI } from '../services/api';
import { registerPushNotifications, sendSubscriptionToBackend, unsubscribePush } from '../utils/pushNotifications';
import toast from 'react-hot-toast';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      authAPI.getMe()
        .then(({ data }) => setUser(data))
        .catch(() => { localStorage.clear(); })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const initPushNotifications = useCallback(async () => {
    const subscription = await registerPushNotifications();
    if (subscription) {
      await sendSubscriptionToBackend(subscription);
    }
  }, []);

  const login = useCallback(async (username, password) => {
    const storedDeviceId = localStorage.getItem('deviceId');
    const { data } = await authAPI.login({ username, password, ...(storedDeviceId && { deviceId: storedDeviceId }) });
    localStorage.setItem('token', data.token);
    localStorage.setItem('refreshToken', data.refreshToken);
    if (data.deviceId) localStorage.setItem('deviceId', data.deviceId);
    setUser(data.user);
    await initPushNotifications();
    return data.user;
  }, [initPushNotifications]);

  const loginWithTokens = useCallback((token, refreshToken, userData) => {
    localStorage.setItem('token', token);
    localStorage.setItem('refreshToken', refreshToken);
    setUser(userData);
    initPushNotifications();
  }, [initPushNotifications]);

  const logout = useCallback(async () => {
    await unsubscribePush();
    try { await authAPI.logout(); } catch {}
    localStorage.clear();
    setUser(null);
  }, []);

  const updateUser = useCallback((updates) => {
    setUser(prev => ({ ...prev, ...updates }));
  }, []);

  const hasPermission = useCallback((permission) => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    return user.permissions?.includes(permission) || false;
  }, [user]);

  return (
    <AuthContext.Provider value={{ user, loading, login, loginWithTokens, logout, updateUser, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
};
