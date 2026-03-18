import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Switch,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { Card } from '../../src/components/Card';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

interface NotificationSettings {
  water_reminders: boolean;
  water_reminder_interval_hours: number;
  meal_reminders: boolean;
  workout_reminders: boolean;
  routine_reminders: boolean;
  morning_summary: boolean;
  evening_summary: boolean;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [settings, setSettings] = useState<NotificationSettings>({
    water_reminders: true,
    water_reminder_interval_hours: 2,
    meal_reminders: true,
    workout_reminders: true,
    routine_reminders: true,
    morning_summary: true,
    evening_summary: true,
  });
  const [scheduledNotifications, setScheduledNotifications] = useState<any[]>([]);

  const getAuthHeader = async () => {
    const token = await AsyncStorage.getItem('auth_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const checkPermissions = async () => {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    
    setPermissionGranted(finalStatus === 'granted');
    return finalStatus === 'granted';
  };

  const fetchSettings = async () => {
    try {
      const headers = await getAuthHeader();
      
      const [settingsRes, scheduledRes] = await Promise.all([
        fetch(`${API_URL}/api/notifications/settings`, { headers }),
        fetch(`${API_URL}/api/notifications/scheduled`, { headers })
      ]);
      
      if (settingsRes.ok) {
        const data = await settingsRes.json();
        setSettings(data);
      }
      if (scheduledRes.ok) {
        const data = await scheduledRes.json();
        setScheduledNotifications(data);
      }
    } catch (error) {
      console.error('Failed to fetch notification settings:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    checkPermissions();
    fetchSettings();
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchSettings();
  }, []);

  const updateSetting = async (key: keyof NotificationSettings, value: boolean | number) => {
    try {
      const headers = await getAuthHeader();
      const newSettings = { ...settings, [key]: value };
      setSettings(newSettings);
      
      await fetch(`${API_URL}/api/notifications/settings`, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: value })
      });
      
      // Reschedule notifications
      await scheduleNotifications(newSettings);
    } catch (error) {
      console.error('Failed to update setting:', error);
    }
  };

  const scheduleNotifications = async (currentSettings: NotificationSettings) => {
    // Cancel all existing notifications
    await Notifications.cancelAllScheduledNotificationsAsync();
    
    if (!permissionGranted) return;
    
    const now = new Date();
    const currentHour = now.getHours();
    
    // Water reminders
    if (currentSettings.water_reminders) {
      const interval = currentSettings.water_reminder_interval_hours;
      for (let hour = 8; hour <= 21; hour += interval) {
        if (hour > currentHour) {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: 'Hydration Reminder',
              body: 'Time to drink some water! Stay hydrated.',
              sound: true,
            },
            trigger: {
              hour,
              minute: 0,
              repeats: true,
            },
          });
        }
      }
    }
    
    // Meal reminders
    if (currentSettings.meal_reminders) {
      const mealTimes = [
        { hour: 8, title: 'Breakfast Time', body: "Don't forget to log your breakfast!" },
        { hour: 12, title: 'Lunch Time', body: "Time for lunch! Remember to track what you eat." },
        { hour: 19, title: 'Dinner Time', body: "Dinner time! Log your meal for accurate tracking." },
      ];
      
      for (const meal of mealTimes) {
        if (meal.hour > currentHour) {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: meal.title,
              body: meal.body,
              sound: true,
            },
            trigger: {
              hour: meal.hour,
              minute: 30,
              repeats: true,
            },
          });
        }
      }
    }
    
    // Workout reminder
    if (currentSettings.workout_reminders && currentHour < 17) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Workout Reminder',
          body: 'Time to get moving! Your body will thank you.',
          sound: true,
        },
        trigger: {
          hour: 17,
          minute: 0,
          repeats: true,
        },
      });
    }
    
    // Morning summary
    if (currentSettings.morning_summary && currentHour < 8) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Good Morning!',
          body: 'Check your daily goals and plan your meals for today.',
          sound: true,
        },
        trigger: {
          hour: 8,
          minute: 0,
          repeats: true,
        },
      });
    }
    
    // Evening summary
    if (currentSettings.evening_summary && currentHour < 21) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Daily Summary',
          body: 'Review your progress for today. Great job!',
          sound: true,
        },
        trigger: {
          hour: 21,
          minute: 0,
          repeats: true,
        },
      });
    }
  };

  const requestPermission = async () => {
    const granted = await checkPermissions();
    if (granted) {
      Alert.alert('Success', 'Notifications enabled!');
      await scheduleNotifications(settings);
    } else {
      Alert.alert(
        'Permission Required',
        'Please enable notifications in your device settings to receive reminders.'
      );
    }
  };

  const getNotificationIcon = (type: string): string => {
    const icons: Record<string, string> = {
      water: 'water',
      meal: 'restaurant',
      workout: 'fitness',
      summary: 'stats-chart',
    };
    return icons[type] || 'notifications';
  };

  const getNotificationColor = (type: string): string => {
    const colors: Record<string, string> = {
      water: '#3B82F6',
      meal: '#F59E0B',
      workout: '#10B981',
      summary: '#8B5CF6',
    };
    return colors[type] || '#64748B';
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
          <Text style={styles.title}>Notifications</Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Permission Status */}
        {!permissionGranted && (
          <Card style={styles.permissionCard}>
            <View style={styles.permissionContent}>
              <Ionicons name="notifications-off" size={32} color="#F59E0B" />
              <View style={styles.permissionText}>
                <Text style={styles.permissionTitle}>Enable Notifications</Text>
                <Text style={styles.permissionDesc}>
                  Get reminders to stay on track with your goals
                </Text>
              </View>
            </View>
            <TouchableOpacity style={styles.enableBtn} onPress={requestPermission}>
              <Text style={styles.enableBtnText}>Enable</Text>
            </TouchableOpacity>
          </Card>
        )}

        {/* Reminder Settings */}
        <Card title="Reminder Settings">
          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Ionicons name="water" size={20} color="#3B82F6" />
              <Text style={styles.settingLabel}>Water Reminders</Text>
            </View>
            <Switch
              value={settings.water_reminders}
              onValueChange={(v) => updateSetting('water_reminders', v)}
              trackColor={{ false: '#334155', true: '#10B981' }}
              thumbColor="#FFFFFF"
            />
          </View>
          
          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Ionicons name="restaurant" size={20} color="#F59E0B" />
              <Text style={styles.settingLabel}>Meal Reminders</Text>
            </View>
            <Switch
              value={settings.meal_reminders}
              onValueChange={(v) => updateSetting('meal_reminders', v)}
              trackColor={{ false: '#334155', true: '#10B981' }}
              thumbColor="#FFFFFF"
            />
          </View>
          
          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Ionicons name="fitness" size={20} color="#10B981" />
              <Text style={styles.settingLabel}>Workout Reminders</Text>
            </View>
            <Switch
              value={settings.workout_reminders}
              onValueChange={(v) => updateSetting('workout_reminders', v)}
              trackColor={{ false: '#334155', true: '#10B981' }}
              thumbColor="#FFFFFF"
            />
          </View>
          
          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Ionicons name="calendar" size={20} color="#EC4899" />
              <Text style={styles.settingLabel}>Routine Reminders</Text>
            </View>
            <Switch
              value={settings.routine_reminders}
              onValueChange={(v) => updateSetting('routine_reminders', v)}
              trackColor={{ false: '#334155', true: '#10B981' }}
              thumbColor="#FFFFFF"
            />
          </View>
        </Card>

        {/* Summary Notifications */}
        <Card title="Daily Summaries">
          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Ionicons name="sunny" size={20} color="#F59E0B" />
              <View>
                <Text style={styles.settingLabel}>Morning Summary</Text>
                <Text style={styles.settingTime}>8:00 AM</Text>
              </View>
            </View>
            <Switch
              value={settings.morning_summary}
              onValueChange={(v) => updateSetting('morning_summary', v)}
              trackColor={{ false: '#334155', true: '#10B981' }}
              thumbColor="#FFFFFF"
            />
          </View>
          
          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Ionicons name="moon" size={20} color="#8B5CF6" />
              <View>
                <Text style={styles.settingLabel}>Evening Summary</Text>
                <Text style={styles.settingTime}>9:00 PM</Text>
              </View>
            </View>
            <Switch
              value={settings.evening_summary}
              onValueChange={(v) => updateSetting('evening_summary', v)}
              trackColor={{ false: '#334155', true: '#10B981' }}
              thumbColor="#FFFFFF"
            />
          </View>
        </Card>

        {/* Upcoming Notifications */}
        {scheduledNotifications.length > 0 && (
          <Card title="Upcoming Today">
            {scheduledNotifications.slice(0, 5).map((notif, index) => (
              <View key={index} style={styles.notifItem}>
                <View style={[
                  styles.notifIcon,
                  { backgroundColor: `${getNotificationColor(notif.type)}20` }
                ]}>
                  <Ionicons
                    name={getNotificationIcon(notif.type) as any}
                    size={18}
                    color={getNotificationColor(notif.type)}
                  />
                </View>
                <View style={styles.notifContent}>
                  <Text style={styles.notifTitle}>{notif.title}</Text>
                  <Text style={styles.notifBody}>{notif.body}</Text>
                </View>
                <Text style={styles.notifTime}>{notif.scheduled_time}</Text>
              </View>
            ))}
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
  permissionCard: { backgroundColor: '#7C2D1220', borderWidth: 1, borderColor: '#F59E0B40' },
  permissionContent: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  permissionText: { flex: 1 },
  permissionTitle: { fontSize: 16, fontWeight: '600', color: '#FFFFFF' },
  permissionDesc: { fontSize: 13, color: '#94A3B8', marginTop: 2 },
  enableBtn: { backgroundColor: '#F59E0B', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 8, alignSelf: 'flex-start' },
  enableBtnText: { color: '#FFFFFF', fontWeight: '600' },
  settingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#334155' },
  settingInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  settingLabel: { fontSize: 14, color: '#FFFFFF' },
  settingTime: { fontSize: 12, color: '#64748B', marginTop: 2 },
  notifItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#334155' },
  notifIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  notifContent: { flex: 1 },
  notifTitle: { fontSize: 14, fontWeight: '600', color: '#FFFFFF' },
  notifBody: { fontSize: 12, color: '#94A3B8', marginTop: 2 },
  notifTime: { fontSize: 12, fontWeight: '600', color: '#10B981' },
});
