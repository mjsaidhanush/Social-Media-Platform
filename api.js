const API_BASE = '/api';

const storage = {
  getToken: () => localStorage.getItem('token'),
  setToken: (token) => localStorage.setItem('token', token),
  removeToken: () => localStorage.removeItem('token'),
  getUser: () => {
    const user = localStorage.getItem('user');
    return user ? JSON.parse(user) : null;
  },
  setUser: (user) => localStorage.setItem('user', JSON.stringify(user)),
  removeUser: () => localStorage.removeItem('user'),
};

const request = async (url, options = {}) => {
  const token = storage.getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE}${url}`, {
    ...options,
    headers,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Something went wrong');
  }

  return data;
};

const api = {
  auth: {
    register: async (username, email, password, displayName) => {
      const data = await request('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ username, email, password, displayName }),
      });
      if (data.token) {
        storage.setToken(data.token);
        storage.setUser(data.user);
      }
      return data;
    },
    login: async (username, password) => {
      const data = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      if (data.token) {
        storage.setToken(data.token);
        storage.setUser(data.user);
      }
      return data;
    },
    me: async () => {
      const data = await request('/auth/me');
      if (data.user) {
        storage.setUser(data.user);
      }
      return data;
    },
    logout: () => {
      storage.removeToken();
      storage.removeUser();
    },
    isAuthenticated: () => !!storage.getToken(),
    getCurrentUser: () => storage.getUser(),
  },
  users: {
    getProfile: (username) => request(`/users/profile/${encodeURIComponent(username)}`),
    updateProfile: async (profileData) => {
      const data = await request('/users/profile', {
        method: 'PUT',
        body: JSON.stringify(profileData),
      });
      if (data.user) {
        // Update stored user details
        const currentUser = storage.getUser();
        storage.setUser({ ...currentUser, ...data.user });
      }
      return data;
    },
    follow: (userId) => request(`/users/${userId}/follow`, { method: 'POST' }),
    unfollow: (userId) => request(`/users/${userId}/unfollow`, { method: 'POST' }),
    getSuggestions: () => request('/users/suggestions'),
  },
  posts: {
    getGlobal: () => request('/posts'),
    getFeed: () => request('/posts/feed'),
    getUserPosts: (username) => request(`/posts/user/${encodeURIComponent(username)}`),
    create: (content, imageUrl) => request('/posts', {
      method: 'POST',
      body: JSON.stringify({ content, imageUrl }),
    }),
    delete: (postId) => request(`/posts/${postId}`, { method: 'DELETE' }),
    like: (postId) => request(`/posts/${postId}/like`, { method: 'POST' }),
    unlike: (postId) => request(`/posts/${postId}/unlike`, { method: 'POST' }),
    getComments: (postId) => request(`/posts/${postId}/comments`),
    addComment: (postId, content) => request(`/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),
    deleteComment: (commentId) => request(`/posts/comments/${commentId}`, { method: 'DELETE' }),
  },
};

window.api = api; // Expose to app.js
