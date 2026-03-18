import AsyncStorage from '@react-native-async-storage/async-storage';
import { FoodAnalysis, FoodLog, WaterLog, DailySummary, WeeklySummary } from '../types';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

async function getAuthHeader(): Promise<Record<string, string>> {
  const token = await AsyncStorage.getItem('auth_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function apiRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const authHeaders = await getAuthHeader();
  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Request failed' }));
    throw new Error(error.detail || 'Request failed');
  }

  return response.json();
}

// Food Analysis API
export const foodApi = {
  analyze: (data: { text?: string; barcode?: string; image_base64?: string }): Promise<FoodAnalysis> =>
    apiRequest('/api/food/analyze', { method: 'POST', body: JSON.stringify(data) }),

  search: (query: string): Promise<Array<{
    fdc_id: number;
    name: string;
    brand: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    serving_size: number;
    serving_unit: string;
  }>> => apiRequest(`/api/food/search?query=${encodeURIComponent(query)}`),

  logFood: (data: {
    food_name: string;
    serving_size: string;
    servings?: number;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
    sugar?: number;
    meal_type: string;
    analysis_data?: any;
  }): Promise<FoodLog> => apiRequest('/api/food/log', { method: 'POST', body: JSON.stringify(data) }),

  getLogs: (date?: string): Promise<FoodLog[]> =>
    apiRequest(`/api/food/logs${date ? `?date=${date}` : ''}`),

  deleteLog: (logId: string): Promise<void> =>
    apiRequest(`/api/food/logs/${logId}`, { method: 'DELETE' }),
};

// Water Tracking API
export const waterApi = {
  log: (amount_ml: number): Promise<WaterLog> =>
    apiRequest('/api/water/log', { method: 'POST', body: JSON.stringify({ amount_ml }) }),

  getLogs: (date?: string): Promise<WaterLog[]> =>
    apiRequest(`/api/water/logs${date ? `?date=${date}` : ''}`),

  getToday: (): Promise<{ total_ml: number; goal_ml: number; progress_percent: number; logs: WaterLog[] }> =>
    apiRequest('/api/water/today'),

  deleteLog: (logId: string): Promise<void> =>
    apiRequest(`/api/water/logs/${logId}`, { method: 'DELETE' }),
};

// Dashboard API
export const dashboardApi = {
  getToday: (): Promise<DailySummary> => apiRequest('/api/dashboard/today'),
  getWeekly: (): Promise<WeeklySummary> => apiRequest('/api/dashboard/weekly'),
};
