import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
});

// Interceptor para agregar token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Interceptor para manejar 401 y 403
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;

    if (error.response?.status === 403) {
      const forbidden = new Error('No permitido');
      forbidden.isForbidden = true;
      forbidden.response = { data: { message: 'No permitido' } };
      return Promise.reject(forbidden);
    }

    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      const refreshToken = localStorage.getItem('refreshToken');
      if (refreshToken) {
        try {
          const { data } = await axios.post('/api/auth/refresh', { refreshToken });
          localStorage.setItem('token', data.token);
          original.headers.Authorization = `Bearer ${data.token}`;
          return api(original);
        } catch {
          localStorage.clear();
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  login: (data) => api.post('/auth/login', data),
  logout: () => api.post('/auth/logout'),
  getMe: () => api.get('/auth/me'),
  updateProfile: (data) => api.put('/auth/profile', data),
  updateAvatar: (formData, onProgress) => {
    const config = onProgress ? { onUploadProgress: (progressEvent) => {
      const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
      onProgress(percent);
    }} : {};
    return api.post('/auth/avatar', formData, config);
  },
  changePassword: (data) => api.put('/auth/password', data),
  saveWebPush: (subscription) => api.post('/auth/web-push', subscription),
  deleteWebPush: (endpoint) => api.delete('/auth/web-push', { data: { endpoint } }),
  getDevices: () => api.get('/auth/devices', { headers: { 'x-device-id': localStorage.getItem('deviceId') || '' } }),
  deleteDevice: (deviceId) => api.delete(`/auth/devices/${deviceId}`),
};

export const usersAPI = {
  getAll: (params) => api.get('/users', { params }),
  getById: (id) => api.get(`/users/${id}`),
};

export const conversationsAPI = {
  getAll: () => api.get('/conversations'),
  createDirect: (userId) => api.post('/conversations/direct', { userId }),
  createGroup: (formData) => api.post('/conversations/group', formData),
  getById: (id) => api.get(`/conversations/${id}`),
  update: (id, formData, onProgress) => {
    const config = onProgress ? { onUploadProgress: (progressEvent) => {
      const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
      onProgress(percent);
    }} : {};
    return api.put(`/conversations/${id}`, formData, config);
  },
  addMembers: (id, userIds) => api.post(`/conversations/${id}/members`, { userIds }),
  removeMember: (id, userId) => api.delete(`/conversations/${id}/members/${userId}`),
  toggleSilence: (id) => api.put(`/conversations/${id}/silence`),
  archiveConversation: (id) => api.put(`/conversations/${id}/archive`),
  unarchiveConversation: (id) => api.put(`/conversations/${id}/unarchive`),
  getArchivedConversations: () => api.get('/conversations/archived'),
  deleteConversation: (id) => api.delete(`/conversations/${id}`),
  getCommunities: () => api.get('/conversations/communities'),
  createCommunity: (name, description) => api.post('/conversations/community', { name, description }),
};

export const messagesAPI = {
  getByConversation: (convId, params) => api.get(`/messages/conversation/${convId}`, { params }),
  send: (convId, formData, type, onProgress) => {
    const config = onProgress ? { onUploadProgress: (progressEvent) => {
      const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
      onProgress(percent);
    }} : {};
    return api.post(`/messages/conversation/${convId}?type=${type || 'text'}`, formData, config);
  },
  edit: (msgId, content) => api.put(`/messages/${msgId}`, { content }),
  delete: (msgId, deleteFor) => api.delete(`/messages/${msgId}`, { data: { deleteFor } }),
  react: (msgId, emoji) => api.post(`/messages/${msgId}/react`, { emoji }),
  markAsRead: (convId, messageId) => api.post(`/messages/conversation/${convId}/read`, { messageId }),
  getReaders: (msgId) => api.get(`/messages/${msgId}/readers`),
  getLinkPreview: (url) => api.get(`/messages/link-preview`, { params: { url } }),
};

export const adminAPI = {
  getStats: () => api.get('/admin/stats'),
  getUsers: (params) => api.get('/admin/users', { params }),
  createUser: (data) => api.post('/admin/users', data),
  updateUser: (id, data) => api.put(`/admin/users/${id}`, data),
  deleteUser: (id) => api.delete(`/admin/users/${id}`),
  resetPassword: (id, password) => api.post(`/admin/users/${id}/reset-password`, { newPassword: password }),
  updateUserPermissions: (id, permissions) => api.put(`/admin/users/${id}/permissions`, { permissions }),
  updateRolePermissions: (role, permissions) => api.put('/admin/roles/permissions', { role, permissions }),
  getRolePermissions: (role) => api.get(`/admin/roles/permissions/${role}`),
  getSettings: () => api.get('/admin/settings'),
  updateSettings: (data) => api.put('/admin/settings', data),
  getAuditLogs: (params) => api.get('/admin/audit-logs', { params }),
};

export default api;
