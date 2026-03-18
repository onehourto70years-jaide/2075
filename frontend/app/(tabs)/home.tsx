import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../src/store/authStore';
import { Card } from '../../src/components/Card';
import { ProgressRing } from '../../src/components/ProgressRing';
import { MacroBar } from '../../src/components/MacroBar';
import { LoadingScreen } from '../../src/components/LoadingScreen';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

interface DailySummary {
  date: string;
  nutrition: {
    calories: { current: number; goal: number; percent: number };
    protein: { current: number; unit: string };
    carbs: { current: number; unit: string };
    fat: { current: number; unit: string };
  };
  hydration: { current: number; goal: number; percent: number };
  fitness?: { steps: number; steps_goal: number; steps_percent: number; workouts: number; calories_burned: number };
  meals: Record<string, any[]>;
  meals_logged: number;
  water_logs: number;
}

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchSummary = async () => {
    try {
      const token = await AsyncStorage.getItem('auth_token');
      if (!token) return;
      
      const response = await fetch(`${API_URL}/api/dashboard/today`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      if (response.ok) {
        const data = await response.json();
        setSummary(data);
      }
    } catch (error) {
      console.error('Failed to fetch summary:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchSummary();
  }, []);

  if (loading) {
    return <LoadingScreen message="Loading dashboard..." />;
  }

  const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#10B981" />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>{greeting()}</Text>
            <Text style={styles.name}>{user?.name || 'User'}</Text>
          </View>
          <TouchableOpacity style={styles.notificationBtn}>
            <Ionicons name="notifications-outline" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Calorie Progress */}
        <Card>
          <View style={styles.calorieCard}>
            <ProgressRing
              progress={summary?.nutrition?.calories?.percent || 0}
              size={140}
              strokeWidth={12}
              color="#10B981"
              value={`${Math.round(summary?.nutrition?.calories?.current || 0)}`}
              label="kcal"
            />
            <View style={styles.calorieInfo}>
              <Text style={styles.calorieTitle}>Today's Calories</Text>
              <Text style={styles.calorieGoal}>
                Goal: {summary?.nutrition?.calories?.goal || 2000} kcal
              </Text>
              <Text style={styles.calorieRemaining}>
                {Math.max(0, (summary?.nutrition?.calories?.goal || 2000) - (summary?.nutrition?.calories?.current || 0)).toFixed(0)} kcal remaining
              </Text>
            </View>
          </View>
        </Card>

        {/* Macros */}
        <Card title="Macronutrients">
          <MacroBar
            label="Protein"
            value={summary?.nutrition?.protein?.current || 0}
            color="#F59E0B"
            maxValue={user?.daily_calorie_goal ? (user.daily_calorie_goal * 0.3) / 4 : 150}
          />
          <MacroBar
            label="Carbs"
            value={summary?.nutrition?.carbs?.current || 0}
            color="#3B82F6"
            maxValue={user?.daily_calorie_goal ? (user.daily_calorie_goal * 0.5) / 4 : 250}
          />
          <MacroBar
            label="Fat"
            value={summary?.nutrition?.fat?.current || 0}
            color="#EF4444"
            maxValue={user?.daily_calorie_goal ? (user.daily_calorie_goal * 0.2) / 9 : 65}
          />
        </Card>

        {/* Hydration */}
        <Card>
          <View style={styles.hydrationCard}>
            <View style={styles.hydrationLeft}>
              <Ionicons name="water" size={32} color="#3B82F6" />
              <View style={styles.hydrationInfo}>
                <Text style={styles.hydrationTitle}>Hydration</Text>
                <Text style={styles.hydrationValue}>
                  {summary?.hydration?.current || 0} / {summary?.hydration?.goal || 2500} ml
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.addWaterBtn}
              onPress={() => router.push('/(tabs)/water')}
            >
              <Ionicons name="add" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          <View style={styles.hydrationBar}>
            <View
              style={[
                styles.hydrationProgress,
                { width: `${summary?.hydration?.percent || 0}%` },
              ]}
            />
          </View>
        </Card>

        {/* Quick Actions */}
        <Card title="Quick Actions">
          <View style={styles.quickActions}>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => router.push('/(tabs)/analyze')}
            >
              <View style={[styles.actionIcon, { backgroundColor: '#10B98120' }]}>
                <Ionicons name="scan" size={24} color="#10B981" />
              </View>
              <Text style={styles.actionText}>Analyze Food</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => router.push('/(tabs)/tracker')}
            >
              <View style={[styles.actionIcon, { backgroundColor: '#F59E0B20' }]}>
                <Ionicons name="add-circle" size={24} color="#F59E0B" />
              </View>
              <Text style={styles.actionText}>Log Meal</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => router.push('/(tabs)/water')}
            >
              <View style={[styles.actionIcon, { backgroundColor: '#3B82F620' }]}>
                <Ionicons name="water" size={24} color="#3B82F6" />
              </View>
              <Text style={styles.actionText}>Add Water</Text>
            </TouchableOpacity>
          </View>
        </Card>

        {/* Today's Meals */}
        <Card title="Today's Meals">
          {summary?.meals_logged === 0 ? (
            <View style={styles.emptyMeals}>
              <Ionicons name="restaurant-outline" size={48} color="#334155" />
              <Text style={styles.emptyText}>No meals logged today</Text>
              <TouchableOpacity
                style={styles.logMealBtn}
                onPress={() => router.push('/(tabs)/tracker')}
              >
                <Text style={styles.logMealText}>Log your first meal</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.mealsGrid}>
              {['breakfast', 'lunch', 'dinner', 'snack'].map((mealType) => {
                const meals = summary?.meals?.[mealType] || [];
                const mealCalories = meals.reduce(
                  (sum, m) => sum + (m.calories || 0) * (m.servings || 1),
                  0
                );
                return (
                  <View key={mealType} style={styles.mealItem}>
                    <Text style={styles.mealType}>
                      {mealType.charAt(0).toUpperCase() + mealType.slice(1)}
                    </Text>
                    <Text style={styles.mealCalories}>
                      {meals.length > 0 ? `${Math.round(mealCalories)} kcal` : '-'}
                    </Text>
                    <Text style={styles.mealCount}>
                      {meals.length} {meals.length === 1 ? 'item' : 'items'}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  greeting: {
    fontSize: 14,
    color: '#94A3B8',
  },
  name: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 4,
  },
  notificationBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calorieCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
  },
  calorieInfo: {
    flex: 1,
  },
  calorieTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  calorieGoal: {
    fontSize: 14,
    color: '#94A3B8',
    marginBottom: 4,
  },
  calorieRemaining: {
    fontSize: 14,
    color: '#10B981',
    fontWeight: '500',
  },
  hydrationCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  hydrationLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  hydrationInfo: {
    gap: 4,
  },
  hydrationTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  hydrationValue: {
    fontSize: 14,
    color: '#94A3B8',
  },
  addWaterBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#3B82F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hydrationBar: {
    height: 8,
    backgroundColor: '#334155',
    borderRadius: 4,
    overflow: 'hidden',
  },
  hydrationProgress: {
    height: '100%',
    backgroundColor: '#3B82F6',
    borderRadius: 4,
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  actionBtn: {
    alignItems: 'center',
    gap: 8,
  },
  actionIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    fontSize: 12,
    color: '#94A3B8',
  },
  emptyMeals: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  emptyText: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 12,
  },
  logMealBtn: {
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 20,
    backgroundColor: '#10B981',
    borderRadius: 20,
  },
  logMealText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  mealsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
  },
  mealItem: {
    width: '50%',
    padding: 6,
  },
  mealType: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  mealCalories: {
    fontSize: 16,
    fontWeight: '700',
    color: '#10B981',
  },
  mealCount: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
});
