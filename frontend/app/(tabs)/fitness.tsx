import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  Alert,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../src/store/authStore';
import { Card } from '../../src/components/Card';
import { Button } from '../../src/components/Button';
import { ProgressRing } from '../../src/components/ProgressRing';
import { format } from 'date-fns';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

interface Exercise {
  id: string;
  name: string;
  category: string;
  description: string;
  calories_per_minute: number;
  muscle_groups: string[];
}

interface WorkoutExercise {
  exercise_name: string;
  sets?: number;
  reps?: number;
  duration_minutes?: number;
  weight_kg?: number;
  calories_burned: number;
}

export default function FitnessScreen() {
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [todaySummary, setTodaySummary] = useState<any>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [showWorkoutModal, setShowWorkoutModal] = useState(false);
  const [showStepsModal, setShowStepsModal] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [steps, setSteps] = useState('');
  const [workoutName, setWorkoutName] = useState('');
  const [workoutExercises, setWorkoutExercises] = useState<WorkoutExercise[]>([]);
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);
  const [exerciseDuration, setExerciseDuration] = useState('');

  const getAuthHeader = async () => {
    const token = await AsyncStorage.getItem('auth_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const fetchData = async () => {
    try {
      const headers = await getAuthHeader();
      
      const [summaryRes, exercisesRes] = await Promise.all([
        fetch(`${API_URL}/api/fitness/summary/today`, { headers }),
        fetch(`${API_URL}/api/fitness/exercises`, { headers })
      ]);
      
      if (summaryRes.ok) setTodaySummary(await summaryRes.json());
      if (exercisesRes.ok) setExercises(await exercisesRes.json());
    } catch (error) {
      console.error('Failed to fetch fitness data:', error);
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

  const logSteps = async () => {
    if (!steps) return;
    
    try {
      const headers = await getAuthHeader();
      const response = await fetch(`${API_URL}/api/fitness/steps`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ steps: parseInt(steps) })
      });
      
      if (response.ok) {
        Alert.alert('Success', 'Steps logged!');
        setShowStepsModal(false);
        setSteps('');
        fetchData();
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to log steps');
    }
  };

  const addExerciseToWorkout = () => {
    if (!selectedExercise || !exerciseDuration) return;
    
    const duration = parseFloat(exerciseDuration);
    const calories = Math.round(selectedExercise.calories_per_minute * duration);
    
    setWorkoutExercises([...workoutExercises, {
      exercise_name: selectedExercise.name,
      duration_minutes: duration,
      calories_burned: calories
    }]);
    
    setSelectedExercise(null);
    setExerciseDuration('');
  };

  const logWorkout = async () => {
    if (!workoutName || workoutExercises.length === 0) {
      Alert.alert('Error', 'Please add workout name and at least one exercise');
      return;
    }
    
    try {
      const headers = await getAuthHeader();
      const totalDuration = workoutExercises.reduce((sum, e) => sum + (e.duration_minutes || 0), 0);
      const totalCalories = workoutExercises.reduce((sum, e) => sum + e.calories_burned, 0);
      
      const response = await fetch(`${API_URL}/api/fitness/workouts`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workout_name: workoutName,
          exercises: workoutExercises,
          total_duration_minutes: totalDuration,
          total_calories_burned: totalCalories
        })
      });
      
      if (response.ok) {
        Alert.alert('Success', 'Workout logged!');
        setShowWorkoutModal(false);
        setWorkoutName('');
        setWorkoutExercises([]);
        fetchData();
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to log workout');
    }
  };

  const categories = ['cardio', 'strength', 'flexibility', 'sports'];
  const filteredExercises = selectedCategory 
    ? exercises.filter(e => e.category === selectedCategory)
    : exercises;

  const stepsGoal = user?.daily_steps_goal || 10000;
  const currentSteps = todaySummary?.steps || 0;
  const stepsPercent = Math.min(100, (currentSteps / stepsGoal) * 100);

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
            <Text style={styles.title}>Fitness</Text>
            <Text style={styles.subtitle}>{format(new Date(), 'EEEE, MMMM d')}</Text>
          </View>
        </View>

        {/* Steps Card */}
        <Card>
          <View style={styles.stepsCard}>
            <ProgressRing
              progress={stepsPercent}
              size={120}
              strokeWidth={10}
              color="#F59E0B"
              value={`${currentSteps.toLocaleString()}`}
              label="steps"
            />
            <View style={styles.stepsInfo}>
              <Text style={styles.stepsTitle}>Daily Steps</Text>
              <Text style={styles.stepsGoal}>Goal: {stepsGoal.toLocaleString()}</Text>
              <Text style={styles.stepsCalories}>
                {todaySummary?.steps_calories || 0} kcal burned
              </Text>
              <TouchableOpacity
                style={styles.updateStepsBtn}
                onPress={() => setShowStepsModal(true)}
              >
                <Ionicons name="add" size={18} color="#FFFFFF" />
                <Text style={styles.updateStepsText}>Update Steps</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Card>

        {/* Today's Summary */}
        <Card title="Today's Activity">
          <View style={styles.summaryGrid}>
            <View style={styles.summaryItem}>
              <Ionicons name="flame" size={24} color="#EF4444" />
              <Text style={styles.summaryValue}>
                {todaySummary?.total_active_calories || 0}
              </Text>
              <Text style={styles.summaryLabel}>Calories Burned</Text>
            </View>
            <View style={styles.summaryItem}>
              <Ionicons name="barbell" size={24} color="#3B82F6" />
              <Text style={styles.summaryValue}>
                {todaySummary?.workout_count || 0}
              </Text>
              <Text style={styles.summaryLabel}>Workouts</Text>
            </View>
            <View style={styles.summaryItem}>
              <Ionicons name="time" size={24} color="#10B981" />
              <Text style={styles.summaryValue}>
                {todaySummary?.total_workout_minutes || 0}
              </Text>
              <Text style={styles.summaryLabel}>Minutes</Text>
            </View>
          </View>
        </Card>

        {/* Quick Log Workout */}
        <Card title="Log Workout">
          <TouchableOpacity
            style={styles.logWorkoutBtn}
            onPress={() => setShowWorkoutModal(true)}
          >
            <Ionicons name="add-circle" size={24} color="#10B981" />
            <Text style={styles.logWorkoutText}>Start New Workout</Text>
          </TouchableOpacity>
        </Card>

        {/* Today's Workouts */}
        {todaySummary?.workouts && todaySummary.workouts.length > 0 && (
          <Card title="Completed Workouts">
            {todaySummary.workouts.map((workout: any, index: number) => (
              <View key={index} style={styles.workoutItem}>
                <View style={styles.workoutIcon}>
                  <Ionicons name="fitness" size={20} color="#10B981" />
                </View>
                <View style={styles.workoutInfo}>
                  <Text style={styles.workoutName}>{workout.workout_name}</Text>
                  <Text style={styles.workoutDetails}>
                    {workout.total_duration_minutes} min • {workout.total_calories_burned} kcal
                  </Text>
                </View>
              </View>
            ))}
          </Card>
        )}

        {/* Exercise Library Preview */}
        <Card title="Exercise Library">
          <View style={styles.categoryTabs}>
            {categories.map((cat) => (
              <TouchableOpacity
                key={cat}
                style={[
                  styles.categoryTab,
                  selectedCategory === cat && styles.categoryTabActive
                ]}
                onPress={() => setSelectedCategory(selectedCategory === cat ? null : cat)}
              >
                <Text style={[
                  styles.categoryTabText,
                  selectedCategory === cat && styles.categoryTabTextActive
                ]}>
                  {cat.charAt(0).toUpperCase() + cat.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.exercisesList}>
            {filteredExercises.slice(0, 5).map((exercise) => (
              <View key={exercise.id} style={styles.exerciseItem}>
                <Text style={styles.exerciseName}>{exercise.name}</Text>
                <Text style={styles.exerciseCalories}>
                  {exercise.calories_per_minute} kcal/min
                </Text>
              </View>
            ))}
          </View>
        </Card>
      </ScrollView>

      {/* Steps Modal */}
      <Modal visible={showStepsModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Log Steps</Text>
              <TouchableOpacity onPress={() => setShowStepsModal(false)}>
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.stepsInput}
              placeholder="Enter steps"
              placeholderTextColor="#64748B"
              value={steps}
              onChangeText={setSteps}
              keyboardType="number-pad"
            />
            <Button title="Log Steps" onPress={logSteps} />
          </View>
        </View>
      </Modal>

      {/* Workout Modal */}
      <Modal visible={showWorkoutModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '85%' }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Log Workout</Text>
              <TouchableOpacity onPress={() => setShowWorkoutModal(false)}>
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <TextInput
                style={styles.stepsInput}
                placeholder="Workout name (e.g., Morning Run)"
                placeholderTextColor="#64748B"
                value={workoutName}
                onChangeText={setWorkoutName}
              />

              {/* Added Exercises */}
              {workoutExercises.length > 0 && (
                <View style={styles.addedExercises}>
                  <Text style={styles.addedTitle}>Added Exercises:</Text>
                  {workoutExercises.map((ex, i) => (
                    <View key={i} style={styles.addedExercise}>
                      <Text style={styles.addedExerciseName}>{ex.exercise_name}</Text>
                      <Text style={styles.addedExerciseInfo}>
                        {ex.duration_minutes} min • {ex.calories_burned} kcal
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Select Exercise */}
              <Text style={styles.selectLabel}>Select Exercise:</Text>
              <View style={styles.exerciseGrid}>
                {exercises.slice(0, 12).map((ex) => (
                  <TouchableOpacity
                    key={ex.id}
                    style={[
                      styles.exerciseOption,
                      selectedExercise?.id === ex.id && styles.exerciseOptionActive
                    ]}
                    onPress={() => setSelectedExercise(ex)}
                  >
                    <Text style={[
                      styles.exerciseOptionText,
                      selectedExercise?.id === ex.id && styles.exerciseOptionTextActive
                    ]}>
                      {ex.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {selectedExercise && (
                <View style={styles.durationRow}>
                  <TextInput
                    style={[styles.stepsInput, { flex: 1 }]}
                    placeholder="Duration (minutes)"
                    placeholderTextColor="#64748B"
                    value={exerciseDuration}
                    onChangeText={setExerciseDuration}
                    keyboardType="number-pad"
                  />
                  <TouchableOpacity style={styles.addExBtn} onPress={addExerciseToWorkout}>
                    <Ionicons name="add" size={24} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              )}

              <Button
                title="Save Workout"
                onPress={logWorkout}
                style={{ marginTop: 16 }}
                disabled={workoutExercises.length === 0}
              />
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
  header: { marginBottom: 24 },
  title: { fontSize: 28, fontWeight: '700', color: '#FFFFFF' },
  subtitle: { fontSize: 14, color: '#94A3B8', marginTop: 4 },
  stepsCard: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  stepsInfo: { flex: 1 },
  stepsTitle: { fontSize: 18, fontWeight: '600', color: '#FFFFFF' },
  stepsGoal: { fontSize: 14, color: '#94A3B8', marginTop: 4 },
  stepsCalories: { fontSize: 14, color: '#F59E0B', marginTop: 4 },
  updateStepsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F59E0B',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 12,
    alignSelf: 'flex-start',
  },
  updateStepsText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  summaryGrid: { flexDirection: 'row', justifyContent: 'space-around' },
  summaryItem: { alignItems: 'center', gap: 4 },
  summaryValue: { fontSize: 24, fontWeight: '700', color: '#FFFFFF' },
  summaryLabel: { fontSize: 12, color: '#94A3B8' },
  logWorkoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: '#10B981',
    borderStyle: 'dashed',
    borderRadius: 12,
  },
  logWorkoutText: { fontSize: 16, fontWeight: '600', color: '#10B981' },
  workoutItem: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#334155' },
  workoutIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#10B98120', alignItems: 'center', justifyContent: 'center' },
  workoutInfo: { flex: 1 },
  workoutName: { fontSize: 14, fontWeight: '600', color: '#FFFFFF' },
  workoutDetails: { fontSize: 12, color: '#94A3B8', marginTop: 2 },
  categoryTabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  categoryTab: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: '#0F172A', borderWidth: 1, borderColor: '#334155' },
  categoryTabActive: { backgroundColor: '#10B981', borderColor: '#10B981' },
  categoryTabText: { fontSize: 12, color: '#64748B' },
  categoryTabTextActive: { color: '#FFFFFF', fontWeight: '600' },
  exercisesList: { gap: 8 },
  exerciseItem: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#334155' },
  exerciseName: { fontSize: 14, color: '#FFFFFF' },
  exerciseCalories: { fontSize: 12, color: '#10B981' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#1E293B', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: '700', color: '#FFFFFF' },
  stepsInput: { backgroundColor: '#0F172A', borderRadius: 12, padding: 16, fontSize: 18, color: '#FFFFFF', borderWidth: 1, borderColor: '#334155', marginBottom: 16, textAlign: 'center' },
  addedExercises: { backgroundColor: '#0F172A', borderRadius: 12, padding: 12, marginBottom: 16 },
  addedTitle: { fontSize: 14, fontWeight: '600', color: '#94A3B8', marginBottom: 8 },
  addedExercise: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  addedExerciseName: { fontSize: 14, color: '#FFFFFF' },
  addedExerciseInfo: { fontSize: 12, color: '#10B981' },
  selectLabel: { fontSize: 14, fontWeight: '600', color: '#94A3B8', marginBottom: 12 },
  exerciseGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  exerciseOption: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: '#0F172A', borderWidth: 1, borderColor: '#334155' },
  exerciseOptionActive: { backgroundColor: '#10B981', borderColor: '#10B981' },
  exerciseOptionText: { fontSize: 12, color: '#94A3B8' },
  exerciseOptionTextActive: { color: '#FFFFFF', fontWeight: '600' },
  durationRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  addExBtn: { width: 48, height: 48, borderRadius: 12, backgroundColor: '#10B981', alignItems: 'center', justifyContent: 'center' },
});
