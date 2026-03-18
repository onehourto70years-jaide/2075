import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { waterApi } from '../../src/utils/api';
import { useAuthStore } from '../../src/store/authStore';
import { WaterLog } from '../../src/types';
import { Card } from '../../src/components/Card';
import { ProgressRing } from '../../src/components/ProgressRing';
import { format } from 'date-fns';
import Svg, { Circle } from 'react-native-svg';

const QUICK_ADD_AMOUNTS = [100, 250, 500, 750];

export default function WaterScreen() {
  const { user } = useAuthStore();
  const [todayData, setTodayData] = useState<{
    total_ml: number;
    goal_ml: number;
    progress_percent: number;
    logs: WaterLog[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = async () => {
    try {
      const data = await waterApi.getToday();
      setTodayData(data);
    } catch (error) {
      console.error('Failed to fetch water data:', error);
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

  const addWater = async (amount: number) => {
    try {
      await waterApi.log(amount);
      fetchData();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to log water');
    }
  };

  const deleteLog = async (logId: string) => {
    Alert.alert(
      'Delete Entry',
      'Are you sure you want to delete this water entry?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await waterApi.deleteLog(logId);
              fetchData();
            } catch (error) {
              Alert.alert('Error', 'Failed to delete entry');
            }
          },
        },
      ]
    );
  };

  const goal = todayData?.goal_ml || user?.daily_water_goal || 2500;
  const current = todayData?.total_ml || 0;
  const progress = Math.min((current / goal) * 100, 100);
  const remaining = Math.max(goal - current, 0);
  const glasses = Math.floor(current / 250);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#3B82F6" />
        }
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Hydration</Text>
        <Text style={styles.subtitle}>{format(new Date(), 'EEEE, MMMM d')}</Text>

        {/* Progress Card */}
        <Card>
          <View style={styles.progressCard}>
            <ProgressRing
              progress={progress}
              size={180}
              strokeWidth={16}
              color="#3B82F6"
              backgroundColor="#1E3A5F"
              value={`${current}`}
              label="ml"
            />
            <View style={styles.progressInfo}>
              <View style={styles.infoRow}>
                <Ionicons name="flag" size={18} color="#10B981" />
                <Text style={styles.infoLabel}>Goal:</Text>
                <Text style={styles.infoValue}>{goal} ml</Text>
              </View>
              <View style={styles.infoRow}>
                <Ionicons name="water" size={18} color="#3B82F6" />
                <Text style={styles.infoLabel}>Remaining:</Text>
                <Text style={styles.infoValue}>{remaining} ml</Text>
              </View>
              <View style={styles.infoRow}>
                <Ionicons name="cafe" size={18} color="#F59E0B" />
                <Text style={styles.infoLabel}>Glasses:</Text>
                <Text style={styles.infoValue}>{glasses} of {Math.ceil(goal / 250)}</Text>
              </View>
            </View>
          </View>
        </Card>

        {/* Quick Add */}
        <Card title="Quick Add">
          <View style={styles.quickAddGrid}>
            {QUICK_ADD_AMOUNTS.map((amount) => (
              <TouchableOpacity
                key={amount}
                style={styles.quickAddBtn}
                onPress={() => addWater(amount)}
              >
                <Ionicons name="water" size={24} color="#3B82F6" />
                <Text style={styles.quickAddAmount}>{amount}</Text>
                <Text style={styles.quickAddUnit}>ml</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity style={styles.customAddBtn} onPress={() => addWater(1000)}>
            <Ionicons name="add-circle" size={20} color="#FFFFFF" />
            <Text style={styles.customAddText}>Add 1 Liter</Text>
          </TouchableOpacity>
        </Card>

        {/* Water Visualization */}
        <Card title="Today's Progress">
          <View style={styles.glassesContainer}>
            {Array.from({ length: Math.ceil(goal / 250) }).map((_, index) => {
              const filled = index < glasses;
              const partial = index === glasses && current % 250 > 0;
              return (
                <View key={index} style={styles.glassWrapper}>
                  <View style={[styles.glass, filled && styles.glassFilled, partial && styles.glassPartial]}>
                    <Ionicons
                      name="water"
                      size={20}
                      color={filled ? '#FFFFFF' : partial ? '#60A5FA' : '#334155'}
                    />
                  </View>
                  <Text style={styles.glassNumber}>{index + 1}</Text>
                </View>
              );
            })}
          </View>
        </Card>

        {/* Recent Logs */}
        <Card title="Today's Intake">
          {!todayData?.logs || todayData.logs.length === 0 ? (
            <View style={styles.emptyLogs}>
              <Ionicons name="water-outline" size={48} color="#334155" />
              <Text style={styles.emptyText}>No water logged yet today</Text>
              <Text style={styles.emptyHint}>Tap the buttons above to start tracking</Text>
            </View>
          ) : (
            todayData.logs.map((log) => (
              <TouchableOpacity
                key={log.id}
                style={styles.logItem}
                onLongPress={() => deleteLog(log.id)}
              >
                <View style={styles.logLeft}>
                  <View style={styles.logIcon}>
                    <Ionicons name="water" size={18} color="#3B82F6" />
                  </View>
                  <View>
                    <Text style={styles.logAmount}>{log.amount_ml} ml</Text>
                    <Text style={styles.logTime}>
                      {format(new Date(log.logged_at), 'h:mm a')}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity onPress={() => deleteLog(log.id)}>
                  <Ionicons name="trash-outline" size={18} color="#EF4444" />
                </TouchableOpacity>
              </TouchableOpacity>
            ))
          )}
        </Card>

        {/* Tips */}
        <Card title="Hydration Tips">
          <View style={styles.tipItem}>
            <Ionicons name="sunny" size={18} color="#F59E0B" />
            <Text style={styles.tipText}>Drink more on hot days or when exercising</Text>
          </View>
          <View style={styles.tipItem}>
            <Ionicons name="alarm" size={18} color="#10B981" />
            <Text style={styles.tipText}>Set reminders to drink water regularly</Text>
          </View>
          <View style={styles.tipItem}>
            <Ionicons name="restaurant" size={18} color="#3B82F6" />
            <Text style={styles.tipText}>Drink a glass before each meal</Text>
          </View>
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
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#94A3B8',
    marginBottom: 24,
  },
  progressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
  },
  progressInfo: {
    flex: 1,
    gap: 12,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  infoLabel: {
    fontSize: 14,
    color: '#94A3B8',
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  quickAddGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16,
  },
  quickAddBtn: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  quickAddAmount: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    marginTop: 8,
  },
  quickAddUnit: {
    fontSize: 12,
    color: '#64748B',
  },
  customAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3B82F6',
    borderRadius: 12,
    paddingVertical: 14,
    gap: 8,
  },
  customAddText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  glassesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  glassWrapper: {
    alignItems: 'center',
  },
  glass: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  glassFilled: {
    backgroundColor: '#3B82F6',
    borderColor: '#3B82F6',
  },
  glassPartial: {
    backgroundColor: '#1E3A5F',
    borderColor: '#3B82F6',
  },
  glassNumber: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 4,
  },
  emptyLogs: {
    alignItems: 'center',
    paddingVertical: 24,
  },
  emptyText: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 12,
  },
  emptyHint: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4,
  },
  logItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  logLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1E3A5F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logAmount: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  logTime: {
    fontSize: 12,
    color: '#64748B',
  },
  tipItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  tipText: {
    flex: 1,
    fontSize: 14,
    color: '#94A3B8',
  },
});
