import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../src/store/authStore';
import { Card } from '../../src/components/Card';
import { format, subDays } from 'date-fns';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';
const { width } = Dimensions.get('window');

export default function AnalyticsScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'weekly' | 'monthly'>('weekly');
  const [weeklyData, setWeeklyData] = useState<any>(null);
  const [monthlyData, setMonthlyData] = useState<any>(null);

  const getAuthHeader = async () => {
    const token = await AsyncStorage.getItem('auth_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const fetchData = async () => {
    try {
      const headers = await getAuthHeader();
      
      const [weeklyRes, monthlyRes] = await Promise.all([
        fetch(`${API_URL}/api/dashboard/weekly`, { headers }),
        fetch(`${API_URL}/api/dashboard/monthly`, { headers })
      ]);
      
      if (weeklyRes.ok) setWeeklyData(await weeklyRes.json());
      if (monthlyRes.ok) setMonthlyData(await monthlyRes.json());
    } catch (error) {
      console.error('Failed to fetch analytics:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, []);

  const data = activeTab === 'weekly' ? weeklyData : monthlyData;
  const maxCalories = data?.daily_data ? Math.max(...data.daily_data.map((d: any) => d.calories || 0), 1) : 1;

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
          <Text style={styles.title}>Analytics</Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Tab Switcher */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'weekly' && styles.tabActive]}
            onPress={() => setActiveTab('weekly')}
          >
            <Text style={[styles.tabText, activeTab === 'weekly' && styles.tabTextActive]}>
              Weekly
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'monthly' && styles.tabActive]}
            onPress={() => setActiveTab('monthly')}
          >
            <Text style={[styles.tabText, activeTab === 'monthly' && styles.tabTextActive]}>
              Monthly
            </Text>
          </TouchableOpacity>
        </View>

        {/* Averages */}
        <Card title="Averages">
          <View style={styles.averagesGrid}>
            <View style={styles.avgItem}>
              <Ionicons name="flame" size={24} color="#F59E0B" />
              <Text style={styles.avgValue}>{Math.round(data?.averages?.calories || 0)}</Text>
              <Text style={styles.avgLabel}>Calories/day</Text>
            </View>
            <View style={styles.avgItem}>
              <Ionicons name="water" size={24} color="#3B82F6" />
              <Text style={styles.avgValue}>{Math.round(data?.averages?.water_ml || 0)}</Text>
              <Text style={styles.avgLabel}>Water (ml)/day</Text>
            </View>
            <View style={styles.avgItem}>
              <Ionicons name="footsteps" size={24} color="#10B981" />
              <Text style={styles.avgValue}>{Math.round(data?.averages?.steps || 0)}</Text>
              <Text style={styles.avgLabel}>Steps/day</Text>
            </View>
          </View>
        </Card>

        {/* Macros Averages */}
        <Card title="Macro Averages">
          <View style={styles.macroRow}>
            <View style={styles.macroItem}>
              <Text style={[styles.macroValue, { color: '#F59E0B' }]}>
                {Math.round(data?.averages?.protein || 0)}g
              </Text>
              <Text style={styles.macroLabel}>Protein</Text>
            </View>
            <View style={styles.macroItem}>
              <Text style={[styles.macroValue, { color: '#3B82F6' }]}>
                {Math.round(data?.averages?.carbs || 0)}g
              </Text>
              <Text style={styles.macroLabel}>Carbs</Text>
            </View>
            <View style={styles.macroItem}>
              <Text style={[styles.macroValue, { color: '#EF4444' }]}>
                {Math.round(data?.averages?.fat || 0)}g
              </Text>
              <Text style={styles.macroLabel}>Fat</Text>
            </View>
          </View>
        </Card>

        {/* Calorie Chart */}
        <Card title="Calorie Intake">
          <View style={styles.chartContainer}>
            {data?.daily_data?.slice(-7).map((day: any, index: number) => {
              const height = (day.calories / maxCalories) * 100;
              const isGoalMet = day.calories >= (user?.daily_calorie_goal || 2000) * 0.9 &&
                               day.calories <= (user?.daily_calorie_goal || 2000) * 1.1;
              return (
                <View key={index} style={styles.barContainer}>
                  <View style={styles.barWrapper}>
                    <View
                      style={[
                        styles.bar,
                        { height: `${Math.max(height, 5)}%` },
                        isGoalMet ? styles.barSuccess : styles.barNormal
                      ]}
                    />
                  </View>
                  <Text style={styles.barLabel}>
                    {day.day_name || format(new Date(day.date), 'EEE')}
                  </Text>
                </View>
              );
            })}
          </View>
          <View style={styles.chartLegend}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
              <Text style={styles.legendText}>Goal Met</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#64748B' }]} />
              <Text style={styles.legendText}>Below/Above Goal</Text>
            </View>
          </View>
        </Card>

        {/* Monthly Goals Met */}
        {activeTab === 'monthly' && monthlyData?.goals_met && (
          <Card title="Goals Achievement">
            <View style={styles.goalsGrid}>
              <View style={styles.goalItem}>
                <View style={styles.goalCircle}>
                  <Text style={styles.goalNumber}>{monthlyData.goals_met.calorie_days}</Text>
                </View>
                <Text style={styles.goalLabel}>Calorie days</Text>
              </View>
              <View style={styles.goalItem}>
                <View style={[styles.goalCircle, { backgroundColor: '#3B82F620' }]}>
                  <Text style={[styles.goalNumber, { color: '#3B82F6' }]}>
                    {monthlyData.goals_met.water_days}
                  </Text>
                </View>
                <Text style={styles.goalLabel}>Water days</Text>
              </View>
              <View style={styles.goalItem}>
                <View style={[styles.goalCircle, { backgroundColor: '#F59E0B20' }]}>
                  <Text style={[styles.goalNumber, { color: '#F59E0B' }]}>
                    {monthlyData.goals_met.steps_days}
                  </Text>
                </View>
                <Text style={styles.goalLabel}>Steps days</Text>
              </View>
              <View style={styles.goalItem}>
                <View style={[styles.goalCircle, { backgroundColor: '#EC489920' }]}>
                  <Text style={[styles.goalNumber, { color: '#EC4899' }]}>
                    {monthlyData.goals_met.workout_days}
                  </Text>
                </View>
                <Text style={styles.goalLabel}>Workout days</Text>
              </View>
            </View>
          </Card>
        )}

        {/* Daily Breakdown */}
        <Card title="Daily Breakdown">
          {data?.daily_data?.slice(-7).reverse().map((day: any, index: number) => (
            <View key={index} style={styles.dayRow}>
              <View style={styles.dayInfo}>
                <Text style={styles.dayName}>
                  {day.day_name || format(new Date(day.date), 'EEEE')}
                </Text>
                <Text style={styles.dayDate}>
                  {format(new Date(day.date), 'MMM d')}
                </Text>
              </View>
              <View style={styles.dayStats}>
                <Text style={styles.dayStat}>{Math.round(day.calories)} kcal</Text>
                <Text style={styles.dayStatSub}>{day.meals_logged || 0} meals</Text>
              </View>
            </View>
          ))}
        </Card>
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
  tabContainer: { flexDirection: 'row', backgroundColor: '#1E293B', borderRadius: 12, padding: 4, marginBottom: 16 },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center', borderRadius: 8 },
  tabActive: { backgroundColor: '#10B981' },
  tabText: { fontSize: 14, fontWeight: '600', color: '#64748B' },
  tabTextActive: { color: '#FFFFFF' },
  averagesGrid: { flexDirection: 'row', justifyContent: 'space-around' },
  avgItem: { alignItems: 'center', gap: 4 },
  avgValue: { fontSize: 20, fontWeight: '700', color: '#FFFFFF' },
  avgLabel: { fontSize: 11, color: '#94A3B8' },
  macroRow: { flexDirection: 'row', justifyContent: 'space-around' },
  macroItem: { alignItems: 'center' },
  macroValue: { fontSize: 24, fontWeight: '700' },
  macroLabel: { fontSize: 12, color: '#94A3B8', marginTop: 4 },
  chartContainer: { flexDirection: 'row', justifyContent: 'space-between', height: 120, alignItems: 'flex-end' },
  barContainer: { alignItems: 'center', flex: 1 },
  barWrapper: { height: 100, width: 24, justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 4 },
  barNormal: { backgroundColor: '#64748B' },
  barSuccess: { backgroundColor: '#10B981' },
  barLabel: { fontSize: 10, color: '#94A3B8', marginTop: 4 },
  chartLegend: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11, color: '#94A3B8' },
  goalsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-around' },
  goalItem: { alignItems: 'center', width: '50%', marginBottom: 16 },
  goalCircle: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#10B98120', alignItems: 'center', justifyContent: 'center' },
  goalNumber: { fontSize: 20, fontWeight: '700', color: '#10B981' },
  goalLabel: { fontSize: 12, color: '#94A3B8', marginTop: 8 },
  dayRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#334155' },
  dayInfo: {},
  dayName: { fontSize: 14, fontWeight: '600', color: '#FFFFFF' },
  dayDate: { fontSize: 12, color: '#64748B', marginTop: 2 },
  dayStats: { alignItems: 'flex-end' },
  dayStat: { fontSize: 14, fontWeight: '600', color: '#10B981' },
  dayStatSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
});
