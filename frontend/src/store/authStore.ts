import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { User } from '../types';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  setUser: (user: User | null) => void;
  setToken: (token: string | null) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  exchangeSession: (sessionId: string) => Promise<void>;
  checkAuth: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (data: Partial<User>) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: null,
  isLoading: true,
  isAuthenticated: false,

  setUser: (user) => set({ user, isAuthenticated: !!user }),
  setToken: (token) => set({ token }),

  login: async (email, password) => {
    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Login failed');
      }

      const data = await response.json();
      await AsyncStorage.setItem('auth_token', data.token);
      
      set({
        token: data.token,
        user: {
          user_id: data.user_id,
          email: data.email,
          name: data.name,
          allergies: [],
          diet_preferences: [],
          daily_calorie_goal: 2000,
          daily_water_goal: 2500,
        },
        isAuthenticated: true,
      });
    } catch (error) {
      throw error;
    }
  },

  register: async (email, password, name) => {
    try {
      const response = await fetch(`${API_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Registration failed');
      }

      const data = await response.json();
      await AsyncStorage.setItem('auth_token', data.token);
      
      set({
        token: data.token,
        user: {
          user_id: data.user_id,
          email: data.email,
          name: data.name,
          allergies: [],
          diet_preferences: [],
          daily_calorie_goal: 2000,
          daily_water_goal: 2500,
        },
        isAuthenticated: true,
      });
    } catch (error) {
      throw error;
    }
  },

  exchangeSession: async (sessionId) => {
    try {
      const response = await fetch(`${API_URL}/api/auth/session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Session-ID': sessionId,
        },
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Session exchange failed');
      }

      const data = await response.json();
      await AsyncStorage.setItem('auth_token', data.session_token);
      
      set({
        token: data.session_token,
        user: data,
        isAuthenticated: true,
      });
    } catch (error) {
      throw error;
    }
  },

  checkAuth: async () => {
    try {
      set({ isLoading: true });
      const token = await AsyncStorage.getItem('auth_token');
      
      if (!token) {
        set({ isLoading: false, isAuthenticated: false });
        return;
      }

      const response = await fetch(`${API_URL}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!response.ok) {
        await AsyncStorage.removeItem('auth_token');
        set({ isLoading: false, isAuthenticated: false, token: null, user: null });
        return;
      }

      const user = await response.json();
      set({ user, token, isAuthenticated: true, isLoading: false });
    } catch (error) {
      set({ isLoading: false, isAuthenticated: false });
    }
  },

  logout: async () => {
    const { token } = get();
    try {
      if (token) {
        await fetch(`${API_URL}/api/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      await AsyncStorage.removeItem('auth_token');
      set({ user: null, token: null, isAuthenticated: false });
    }
  },

  updateProfile: async (data) => {
    const { token, user } = get();
    if (!token) throw new Error('Not authenticated');

    const response = await fetch(`${API_URL}/api/users/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      throw new Error('Failed to update profile');
    }

    const updatedUser = await response.json();
    set({ user: updatedUser });
  },
}));
