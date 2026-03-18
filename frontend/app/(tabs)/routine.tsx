import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Modal,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../src/store/authStore';
import { Card } from '../../src/components/Card';
import { Button } from '../../src/components/Button';
import { format } from 'date-fns';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

interface RoutineActivity {
  id: string;
  name: string;
  category: string;
  start_time: string;
  end_time: string;
  priority: string;
  is_completed: boolean;
}

interface Routine {
  id: string;
  name: string;
  activities: RoutineActivity[];
}

export default function RoutineScreen() {
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [activeRoutine, setActiveRoutine] = useState<any>(null);
  const [showTemplates, setShowTemplates] = useState(false);

  const getAuthHeader = async () => {
    const token = await AsyncStorage.getItem('auth_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const fetchData = async () => {
    try {
      const headers = await getAuthHeader();
      
      const [routinesRes, templatesRes] = await Promise.all([
        fetch(`${API_URL}/api/routine/`, { headers }),
        fetch(`${API_URL}/api/routine/templates`, { headers })
      ]);
      
      if (routinesRes.ok) {
        const routinesData = await routinesRes.json();
        setRoutines(routinesData);
        
        // Get today's progress for the first routine
        if (routinesData.length > 0) {
          const todayRes = await fetch(
            `${API_URL}/api/routine/${routinesData[0].id}/today`,
            { headers }
          );
          if (todayRes.ok) {
            setActiveRoutine(await todayRes.json());
          }
        }
      }
      if (templatesRes.ok) setTemplates(await templatesRes.json());
    } catch (error) {
      console.error('Failed to fetch routines:', error);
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

  const toggleActivity = async (activityId: string, isCompleted: boolean) => {
    if (!activeRoutine) return;
    
    try {
      const headers = await getAuthHeader();
      const response = await fetch(
        `${API_URL}/api/routine/${activeRoutine.routine.id}/complete-activity`,
        {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ activity_id: activityId, is_completed: !isCompleted })
        }
      );
      
      if (response.ok) {
        fetchData();
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to update activity');
    }
  };

  const createFromTemplate = async (template: any) => {
    try {
      const headers = await getAuthHeader();
      const response = await fetch(`${API_URL}/api/routine/`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: template.name,
          activities: template.activities
        })
      });
      
      if (response.ok) {
        Alert.alert('Success', 'Routine created!');
        setShowTemplates(false);
        fetchData();
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to create routine');
    }
  };

  const getCategoryColor = (category: string) => {
    const colors: Record<string, string> = {
      work: '#3B82F6',
      health: '#10B981',
      fitness: '#F59E0B',
      sleep: '#8B5CF6',
      personal: '#EC4899',
    };
    return colors[category] || '#64748B';
  };

  const getCategoryIcon = (category: string): string => {
    const icons: Record<string, string> = {
      work: 'briefcase',
      health: 'heart',
      fitness: 'fitness',
      sleep: 'moon',
      personal: 'person',
    };
    return icons[category] || 'ellipse';
  };

  const currentTime = format(new Date(), 'HH:mm');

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
            <Text style={styles.title}>Routine</Text>
            <Text style={styles.subtitle}>{format(new Date(), 'EEEE, MMMM d')}</Text>
          </View>
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => setShowTemplates(true)}
          >
            <Ionicons name="add" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Current Activity */}
        {activeRoutine?.current_activity && (
          <Card style={styles.currentCard}>
            <View style={styles.currentHeader}>
              <View style={styles.liveIndicator}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>NOW</Text>
              </View>
            </View>
            <Text style={styles.currentName}>{activeRoutine.current_activity.name}</Text>
            <Text style={styles.currentTime}>
              {activeRoutine.current_activity.start_time} - {activeRoutine.current_activity.end_time}
            </Text>
            {activeRoutine.next_activity && (
              <View style={styles.nextActivity}>
                <Text style={styles.nextLabel}>Up next:</Text>
                <Text style={styles.nextName}>{activeRoutine.next_activity.name}</Text>
                <Text style={styles.nextTime}>at {activeRoutine.next_activity.start_time}</Text>
              </View>
            )}
          </Card>
        )}

        {/* Progress */}
        {activeRoutine && (
          <Card>
            <View style={styles.progressHeader}>
              <Text style={styles.progressTitle}>Today's Progress</Text>
              <Text style={styles.progressPercent}>
                {Math.round(activeRoutine.adherence_percent)}%
              </Text>
            </View>
            <View style={styles.progressBar}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${activeRoutine.adherence_percent}%` }
                ]}
              />
            </View>
            <Text style={styles.progressSub}>
              {activeRoutine.completed_activities?.length || 0} of{' '}
              {activeRoutine.routine?.activities?.length || 0} activities completed
            </Text>
          </Card>
        )}

        {/* Timeline */}
        {activeRoutine?.routine?.activities && (
          <Card title="Today's Schedule">
            <View style={styles.timeline}>
              {activeRoutine.routine.activities.map((activity: RoutineActivity, index: number) => {
                const isPast = activity.end_time < currentTime;
                const isCurrent = activity.start_time <= currentTime && activity.end_time >= currentTime;
                
                return (
                  <TouchableOpacity
                    key={activity.id}
                    style={styles.timelineItem}
                    onPress={() => toggleActivity(activity.id, activity.is_completed)}
                  >
                    <View style={styles.timelineLeft}>
                      <Text style={[
                        styles.timelineTime,
                        isPast && styles.timelinePast,
                        isCurrent && styles.timelineCurrent
                      ]}>
                        {activity.start_time}
                      </Text>
                    </View>
                    <View style={styles.timelineLine}>
                      <View style={[
                        styles.timelineDot,
                        { backgroundColor: getCategoryColor(activity.category) },
                        activity.is_completed && styles.timelineDotCompleted
                      ]}>
                        {activity.is_completed && (
                          <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                        )}
                      </View>
                      {index < activeRoutine.routine.activities.length - 1 && (
                        <View style={[
                          styles.timelineConnector,
                          activity.is_completed && styles.timelineConnectorCompleted
                        ]} />
                      )}
                    </View>
                    <View style={[
                      styles.timelineContent,
                      isCurrent && styles.timelineContentCurrent
                    ]}>
                      <View style={styles.timelineHeader}>
                        <Ionicons
                          name={getCategoryIcon(activity.category) as any}
                          size={16}
                          color={getCategoryColor(activity.category)}
                        />
                        <Text style={[
                          styles.timelineName,
                          activity.is_completed && styles.timelineNameCompleted
                        ]}>
                          {activity.name}
                        </Text>
                      </View>
                      <Text style={styles.timelineDuration}>
                        {activity.start_time} - {activity.end_time}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Card>
        )}

        {/* No Routine */}
        {routines.length === 0 && !loading && (
          <Card>
            <View style={styles.emptyState}>
              <Ionicons name="calendar-outline" size={64} color="#334155" />
              <Text style={styles.emptyTitle}>No Routines Yet</Text>
              <Text style={styles.emptyText}>Create a routine to start tracking your daily activities</Text>
              <Button
                title="Browse Templates"
                onPress={() => setShowTemplates(true)}
                style={{ marginTop: 16 }}
              />
            </View>
          </Card>
        )}
      </ScrollView>

      {/* Templates Modal */}
      <Modal visible={showTemplates} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Routine Templates</Text>
              <TouchableOpacity onPress={() => setShowTemplates(false)}>
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {templates.map((template) => (
                <TouchableOpacity
                  key={template.id}
                  style={styles.templateCard}
                  onPress={() => createFromTemplate(template)}
                >
                  <Text style={styles.templateName}>{template.name}</Text>
                  <Text style={styles.templateDesc}>{template.description}</Text>
                  <Text style={styles.templateCount}>
                    {template.activities.length} activities
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F172A' },
  scrollView: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  title: { fontSize: 28, fontWeight: '700', color: '#FFFFFF' },
  subtitle: { fontSize: 14, color: '#94A3B8', marginTop: 4 },
  addBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#10B981', alignItems: 'center', justifyContent: 'center' },
  currentCard: { backgroundColor: '#10B98120', borderWidth: 1, borderColor: '#10B981' },
  currentHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  liveIndicator: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#10B981' },
  liveText: { fontSize: 12, fontWeight: '700', color: '#10B981' },
  currentName: { fontSize: 20, fontWeight: '700', color: '#FFFFFF' },
  currentTime: { fontSize: 14, color: '#94A3B8', marginTop: 4 },
  nextActivity: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#10B98140' },
  nextLabel: { fontSize: 12, color: '#94A3B8' },
  nextName: { fontSize: 14, fontWeight: '600', color: '#FFFFFF', marginTop: 2 },
  nextTime: { fontSize: 12, color: '#94A3B8' },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  progressTitle: { fontSize: 16, fontWeight: '600', color: '#FFFFFF' },
  progressPercent: { fontSize: 18, fontWeight: '700', color: '#10B981' },
  progressBar: { height: 8, backgroundColor: '#334155', borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#10B981', borderRadius: 4 },
  progressSub: { fontSize: 12, color: '#94A3B8', marginTop: 8 },
  timeline: { marginTop: 8 },
  timelineItem: { flexDirection: 'row', marginBottom: 4 },
  timelineLeft: { width: 50 },
  timelineTime: { fontSize: 12, color: '#64748B' },
  timelinePast: { color: '#475569' },
  timelineCurrent: { color: '#10B981', fontWeight: '600' },
  timelineLine: { width: 24, alignItems: 'center' },
  timelineDot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  timelineDotCompleted: { backgroundColor: '#10B981' },
  timelineConnector: { width: 2, flex: 1, backgroundColor: '#334155', marginVertical: 4 },
  timelineConnectorCompleted: { backgroundColor: '#10B981' },
  timelineContent: { flex: 1, paddingLeft: 12, paddingBottom: 16 },
  timelineContentCurrent: { backgroundColor: '#10B98110', marginLeft: 8, paddingLeft: 12, paddingTop: 8, paddingBottom: 12, borderRadius: 8, marginBottom: 8 },
  timelineHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timelineName: { fontSize: 14, fontWeight: '500', color: '#FFFFFF' },
  timelineNameCompleted: { textDecorationLine: 'line-through', color: '#64748B' },
  timelineDuration: { fontSize: 12, color: '#64748B', marginTop: 2 },
  emptyState: { alignItems: 'center', paddingVertical: 32 },
  emptyTitle: { fontSize: 18, fontWeight: '600', color: '#FFFFFF', marginTop: 16 },
  emptyText: { fontSize: 14, color: '#64748B', textAlign: 'center', marginTop: 8 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#1E293B', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '80%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: '700', color: '#FFFFFF' },
  templateCard: { backgroundColor: '#0F172A', borderRadius: 12, padding: 16, marginBottom: 12 },
  templateName: { fontSize: 16, fontWeight: '600', color: '#FFFFFF' },
  templateDesc: { fontSize: 14, color: '#94A3B8', marginTop: 4 },
  templateCount: { fontSize: 12, color: '#10B981', marginTop: 8 },
});
