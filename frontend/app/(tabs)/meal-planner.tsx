import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../src/store/authStore';
import { Card } from '../../src/components/Card';
import { Button } from '../../src/components/Button';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

interface MealItem {
  meal_type: string;
  food_name: string;
  serving_size: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  recipe?: string;
}

interface DayPlan {
  day: string;
  meals: MealItem[];
  total_calories: number;
  total_protein: number;
  total_carbs: number;
  total_fat: number;
}

interface MealPlan {
  id: string;
  name: string;
  days: DayPlan[];
  goal: string;
  diet_type: string;
  created_at: string;
}

export default function MealPlannerScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [plans, setPlans] = useState<MealPlan[]>([]);
  const [activePlan, setActivePlan] = useState<MealPlan | null>(null);
  const [selectedDay, setSelectedDay] = useState<string>('monday');

  const getAuthHeader = async () => {
    const token = await AsyncStorage.getItem('auth_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const fetchPlans = async () => {
    try {
      const headers = await getAuthHeader();
      const response = await fetch(`${API_URL}/api/meal-planner/plans`, { headers });
      if (response.ok) {
        const data = await response.json();
        setPlans(data);
        if (data.length > 0) {
          setActivePlan(data[0]);
        }
      }
    } catch (error) {
      console.error('Failed to fetch meal plans:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchPlans();
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchPlans();
  }, []);

  const generatePlan = async () => {
    setGenerating(true);
    try {
      const headers = await getAuthHeader();
      const response = await fetch(`${API_URL}/api/meal-planner/generate`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: user?.goal || 'maintenance',
          diet_type: user?.diet_preferences?.[0] || 'balanced',
          calorie_target: user?.daily_calorie_goal || 2000,
          exclude_ingredients: user?.allergies || []
        })
      });
      
      if (response.ok) {
        const newPlan = await response.json();
        setPlans([newPlan, ...plans]);
        setActivePlan(newPlan);
        Alert.alert('Success', 'Meal plan generated!');
      } else {
        Alert.alert('Error', 'Failed to generate meal plan');
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to generate meal plan');
    } finally {
      setGenerating(false);
    }
  };

  const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const currentDayPlan = activePlan?.days?.find(d => d.day === selectedDay);

  const getMealIcon = (mealType: string): string => {
    const icons: Record<string, string> = {
      breakfast: 'sunny',
      lunch: 'partly-sunny',
      dinner: 'moon',
      snack: 'cafe',
    };
    return icons[mealType] || 'restaurant';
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
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.title}>Meal Planner</Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Generate Button */}
        <Card>
          <View style={styles.generateCard}>
            <View style={styles.generateInfo}>
              <Text style={styles.generateTitle}>AI Meal Plan</Text>
              <Text style={styles.generateDesc}>
                Generate a personalized weekly meal plan based on your goals
              </Text>
            </View>
            <Button
              title={generating ? 'Generating...' : 'Generate'}
              onPress={generatePlan}
              loading={generating}
              disabled={generating}
              size="small"
            />
          </View>
        </Card>

        {activePlan ? (
          <>
            {/* Day Selector */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.daySelector}
            >
              {days.map((day) => (
                <TouchableOpacity
                  key={day}
                  style={[
                    styles.dayTab,
                    selectedDay === day && styles.dayTabActive
                  ]}
                  onPress={() => setSelectedDay(day)}
                >
                  <Text style={[
                    styles.dayTabText,
                    selectedDay === day && styles.dayTabTextActive
                  ]}>
                    {day.charAt(0).toUpperCase() + day.slice(1, 3)}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Day Summary */}
            {currentDayPlan && (
              <Card>
                <View style={styles.daySummary}>
                  <View style={styles.summaryItem}>
                    <Text style={styles.summaryValue}>{Math.round(currentDayPlan.total_calories)}</Text>
                    <Text style={styles.summaryLabel}>kcal</Text>
                  </View>
                  <View style={styles.summaryItem}>
                    <Text style={[styles.summaryValue, { color: '#F59E0B' }]}>
                      {Math.round(currentDayPlan.total_protein)}g
                    </Text>
                    <Text style={styles.summaryLabel}>Protein</Text>
                  </View>
                  <View style={styles.summaryItem}>
                    <Text style={[styles.summaryValue, { color: '#3B82F6' }]}>
                      {Math.round(currentDayPlan.total_carbs)}g
                    </Text>
                    <Text style={styles.summaryLabel}>Carbs</Text>
                  </View>
                  <View style={styles.summaryItem}>
                    <Text style={[styles.summaryValue, { color: '#EF4444' }]}>
                      {Math.round(currentDayPlan.total_fat)}g
                    </Text>
                    <Text style={styles.summaryLabel}>Fat</Text>
                  </View>
                </View>
              </Card>
            )}

            {/* Meals */}
            {currentDayPlan?.meals?.map((meal, index) => (
              <Card key={index}>
                <View style={styles.mealHeader}>
                  <View style={styles.mealIcon}>
                    <Ionicons name={getMealIcon(meal.meal_type) as any} size={20} color="#10B981" />
                  </View>
                  <View style={styles.mealInfo}>
                    <Text style={styles.mealType}>
                      {meal.meal_type.charAt(0).toUpperCase() + meal.meal_type.slice(1)}
                    </Text>
                    <Text style={styles.mealCalories}>{Math.round(meal.calories)} kcal</Text>
                  </View>
                </View>
                <Text style={styles.mealName}>{meal.food_name}</Text>
                <Text style={styles.mealServing}>{meal.serving_size}</Text>
                <View style={styles.mealMacros}>
                  <Text style={styles.mealMacro}>P: {Math.round(meal.protein)}g</Text>
                  <Text style={styles.mealMacro}>C: {Math.round(meal.carbs)}g</Text>
                  <Text style={styles.mealMacro}>F: {Math.round(meal.fat)}g</Text>
                </View>
                {meal.recipe && (
                  <View style={styles.recipeBox}>
                    <Text style={styles.recipeLabel}>Recipe Notes:</Text>
                    <Text style={styles.recipeText}>{meal.recipe}</Text>
                  </View>
                )}
              </Card>
            ))}
          </>
        ) : (
          <Card>
            <View style={styles.emptyState}>
              <Ionicons name="restaurant-outline" size={64} color="#334155" />
              <Text style={styles.emptyTitle}>No Meal Plans Yet</Text>
              <Text style={styles.emptyText}>
                Generate an AI-powered meal plan tailored to your goals
              </Text>
            </View>
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F172A' },
  scrollView: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1E293B', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700', color: '#FFFFFF' },
  generateCard: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  generateInfo: { flex: 1 },
  generateTitle: { fontSize: 16, fontWeight: '600', color: '#FFFFFF' },
  generateDesc: { fontSize: 12, color: '#94A3B8', marginTop: 4 },
  daySelector: { marginBottom: 16 },
  dayTab: { paddingHorizontal: 16, paddingVertical: 10, marginRight: 8, borderRadius: 20, backgroundColor: '#1E293B' },
  dayTabActive: { backgroundColor: '#10B981' },
  dayTabText: { fontSize: 14, fontWeight: '600', color: '#64748B' },
  dayTabTextActive: { color: '#FFFFFF' },
  daySummary: { flexDirection: 'row', justifyContent: 'space-around' },
  summaryItem: { alignItems: 'center' },
  summaryValue: { fontSize: 20, fontWeight: '700', color: '#10B981' },
  summaryLabel: { fontSize: 12, color: '#94A3B8', marginTop: 4 },
  mealHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  mealIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#10B98120', alignItems: 'center', justifyContent: 'center' },
  mealInfo: { flex: 1 },
  mealType: { fontSize: 14, fontWeight: '600', color: '#FFFFFF' },
  mealCalories: { fontSize: 12, color: '#10B981' },
  mealName: { fontSize: 16, fontWeight: '600', color: '#FFFFFF', marginBottom: 4 },
  mealServing: { fontSize: 14, color: '#94A3B8', marginBottom: 8 },
  mealMacros: { flexDirection: 'row', gap: 16 },
  mealMacro: { fontSize: 12, color: '#64748B' },
  recipeBox: { backgroundColor: '#0F172A', borderRadius: 8, padding: 12, marginTop: 12 },
  recipeLabel: { fontSize: 12, fontWeight: '600', color: '#94A3B8', marginBottom: 4 },
  recipeText: { fontSize: 13, color: '#CBD5E1', lineHeight: 20 },
  emptyState: { alignItems: 'center', paddingVertical: 32 },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: '#FFFFFF', marginTop: 16 },
  emptyText: { fontSize: 14, color: '#64748B', textAlign: 'center', marginTop: 8 },
});
