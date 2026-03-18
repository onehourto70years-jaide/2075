import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  RefreshControl,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { foodApi } from '../../src/utils/api';
import { FoodLog } from '../../src/types';
import { Card } from '../../src/components/Card';
import { Button } from '../../src/components/Button';
import { Input } from '../../src/components/Input';
import { MacroBar } from '../../src/components/MacroBar';
import { format } from 'date-fns';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';

export default function TrackerScreen() {
  const [logs, setLogs] = useState<FoodLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedMealType, setSelectedMealType] = useState('snack');
  
  // Manual entry form
  const [manualEntry, setManualEntry] = useState({
    food_name: '',
    serving_size: '100g',
    servings: '1',
    calories: '',
    protein: '',
    carbs: '',
    fat: '',
  });

  const fetchLogs = async () => {
    try {
      const today = format(new Date(), 'yyyy-MM-dd');
      const data = await foodApi.getLogs(today);
      setLogs(data);
    } catch (error) {
      console.error('Failed to fetch logs:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchLogs();
  }, []);

  const searchFood = async () => {
    if (!searchQuery.trim()) return;
    
    setSearching(true);
    try {
      const results = await foodApi.search(searchQuery);
      setSearchResults(results);
    } catch (error) {
      console.error('Search failed:', error);
    } finally {
      setSearching(false);
    }
  };

  const logFoodFromSearch = async (food: any) => {
    try {
      await foodApi.logFood({
        food_name: food.name,
        serving_size: `${food.serving_size}${food.serving_unit}`,
        calories: food.calories,
        protein: food.protein,
        carbs: food.carbs,
        fat: food.fat,
        meal_type: selectedMealType,
      });
      Alert.alert('Success', 'Food logged successfully!');
      setShowModal(false);
      setSearchResults([]);
      setSearchQuery('');
      fetchLogs();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to log food');
    }
  };

  const logManualFood = async () => {
    if (!manualEntry.food_name.trim() || !manualEntry.calories) {
      Alert.alert('Error', 'Please enter food name and calories');
      return;
    }

    try {
      await foodApi.logFood({
        food_name: manualEntry.food_name,
        serving_size: manualEntry.serving_size,
        servings: parseFloat(manualEntry.servings) || 1,
        calories: parseFloat(manualEntry.calories) || 0,
        protein: parseFloat(manualEntry.protein) || 0,
        carbs: parseFloat(manualEntry.carbs) || 0,
        fat: parseFloat(manualEntry.fat) || 0,
        meal_type: selectedMealType,
      });
      Alert.alert('Success', 'Food logged successfully!');
      setShowModal(false);
      setManualEntry({
        food_name: '',
        serving_size: '100g',
        servings: '1',
        calories: '',
        protein: '',
        carbs: '',
        fat: '',
      });
      fetchLogs();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to log food');
    }
  };

  const deleteLog = async (logId: string) => {
    Alert.alert(
      'Delete Food',
      'Are you sure you want to delete this entry?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await foodApi.deleteLog(logId);
              fetchLogs();
            } catch (error) {
              Alert.alert('Error', 'Failed to delete entry');
            }
          },
        },
      ]
    );
  };

  const todayTotals = logs.reduce(
    (acc, log) => ({
      calories: acc.calories + (log.calories || 0) * (log.servings || 1),
      protein: acc.protein + (log.protein || 0) * (log.servings || 1),
      carbs: acc.carbs + (log.carbs || 0) * (log.servings || 1),
      fat: acc.fat + (log.fat || 0) * (log.servings || 1),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  const mealTypes = ['breakfast', 'lunch', 'dinner', 'snack'];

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
            <Text style={styles.title}>Food Tracker</Text>
            <Text style={styles.subtitle}>{format(new Date(), 'EEEE, MMMM d')}</Text>
          </View>
          <TouchableOpacity style={styles.addBtn} onPress={() => setShowModal(true)}>
            <Ionicons name="add" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Today's Summary */}
        <Card>
          <View style={styles.summaryHeader}>
            <Text style={styles.summaryTitle}>Today's Intake</Text>
            <View style={styles.calorieBadge}>
              <Text style={styles.calorieText}>{Math.round(todayTotals.calories)} kcal</Text>
            </View>
          </View>
          <View style={styles.macroSummary}>
            <MacroBar label="Protein" value={todayTotals.protein} color="#F59E0B" />
            <MacroBar label="Carbs" value={todayTotals.carbs} color="#3B82F6" />
            <MacroBar label="Fat" value={todayTotals.fat} color="#EF4444" />
          </View>
        </Card>

        {/* Meal Sections */}
        {mealTypes.map((mealType) => {
          const mealLogs = logs.filter((log) => log.meal_type === mealType);
          const mealCalories = mealLogs.reduce(
            (sum, log) => sum + (log.calories || 0) * (log.servings || 1),
            0
          );

          return (
            <Card key={mealType}>
              <View style={styles.mealHeader}>
                <View style={styles.mealTitleRow}>
                  <Ionicons
                    name={
                      mealType === 'breakfast'
                        ? 'sunny'
                        : mealType === 'lunch'
                        ? 'partly-sunny'
                        : mealType === 'dinner'
                        ? 'moon'
                        : 'cafe'
                    }
                    size={20}
                    color="#10B981"
                  />
                  <Text style={styles.mealTitle}>
                    {mealType.charAt(0).toUpperCase() + mealType.slice(1)}
                  </Text>
                </View>
                <Text style={styles.mealCalories}>{Math.round(mealCalories)} kcal</Text>
              </View>

              {mealLogs.length === 0 ? (
                <TouchableOpacity
                  style={styles.emptyMeal}
                  onPress={() => {
                    setSelectedMealType(mealType);
                    setShowModal(true);
                  }}
                >
                  <Ionicons name="add-circle-outline" size={24} color="#334155" />
                  <Text style={styles.emptyMealText}>Add {mealType}</Text>
                </TouchableOpacity>
              ) : (
                mealLogs.map((log) => (
                  <TouchableOpacity
                    key={log.id}
                    style={styles.foodItem}
                    onLongPress={() => deleteLog(log.id)}
                  >
                    <View style={styles.foodInfo}>
                      <Text style={styles.foodName}>{log.food_name}</Text>
                      <Text style={styles.foodServing}>
                        {log.servings > 1 ? `${log.servings}x ` : ''}{log.serving_size}
                      </Text>
                    </View>
                    <View style={styles.foodNutrients}>
                      <Text style={styles.foodCalories}>
                        {Math.round((log.calories || 0) * (log.servings || 1))} kcal
                      </Text>
                      <View style={styles.foodMacros}>
                        <Text style={styles.macroText}>P: {((log.protein || 0) * (log.servings || 1)).toFixed(0)}g</Text>
                        <Text style={styles.macroText}>C: {((log.carbs || 0) * (log.servings || 1)).toFixed(0)}g</Text>
                        <Text style={styles.macroText}>F: {((log.fat || 0) * (log.servings || 1)).toFixed(0)}g</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </Card>
          );
        })}
      </ScrollView>

      {/* Add Food Modal */}
      <Modal visible={showModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Food</Text>
              <TouchableOpacity onPress={() => setShowModal(false)}>
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <KeyboardAwareScrollView showsVerticalScrollIndicator={false}>
              {/* Meal Type Selector */}
              <Text style={styles.sectionLabel}>Meal Type</Text>
              <View style={styles.mealTypeSelector}>
                {mealTypes.map((type) => (
                  <TouchableOpacity
                    key={type}
                    style={[
                      styles.mealTypeBtn,
                      selectedMealType === type && styles.mealTypeBtnActive,
                    ]}
                    onPress={() => setSelectedMealType(type)}
                  >
                    <Text
                      style={[
                        styles.mealTypeBtnText,
                        selectedMealType === type && styles.mealTypeBtnTextActive,
                      ]}
                    >
                      {type.charAt(0).toUpperCase() + type.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Search */}
              <Text style={styles.sectionLabel}>Search Food Database</Text>
              <View style={styles.searchContainer}>
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search foods..."
                  placeholderTextColor="#64748B"
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  onSubmitEditing={searchFood}
                />
                <TouchableOpacity style={styles.searchBtn} onPress={searchFood}>
                  <Ionicons name="search" size={20} color="#FFFFFF" />
                </TouchableOpacity>
              </View>

              {searchResults.length > 0 && (
                <View style={styles.searchResults}>
                  {searchResults.map((food, index) => (
                    <TouchableOpacity
                      key={index}
                      style={styles.searchResultItem}
                      onPress={() => logFoodFromSearch(food)}
                    >
                      <View>
                        <Text style={styles.searchFoodName}>{food.name}</Text>
                        {food.brand && <Text style={styles.searchFoodBrand}>{food.brand}</Text>}
                      </View>
                      <Text style={styles.searchFoodCal}>{Math.round(food.calories)} kcal</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* Manual Entry */}
              <Text style={[styles.sectionLabel, { marginTop: 24 }]}>Or Enter Manually</Text>
              <Input
                label="Food Name"
                placeholder="e.g., Grilled Chicken Breast"
                value={manualEntry.food_name}
                onChangeText={(text) => setManualEntry({ ...manualEntry, food_name: text })}
              />
              <View style={styles.row}>
                <Input
                  label="Serving Size"
                  placeholder="100g"
                  value={manualEntry.serving_size}
                  onChangeText={(text) => setManualEntry({ ...manualEntry, serving_size: text })}
                  containerStyle={{ flex: 1, marginRight: 8 }}
                />
                <Input
                  label="Servings"
                  placeholder="1"
                  value={manualEntry.servings}
                  onChangeText={(text) => setManualEntry({ ...manualEntry, servings: text })}
                  keyboardType="numeric"
                  containerStyle={{ flex: 1, marginLeft: 8 }}
                />
              </View>
              <Input
                label="Calories"
                placeholder="0"
                value={manualEntry.calories}
                onChangeText={(text) => setManualEntry({ ...manualEntry, calories: text })}
                keyboardType="numeric"
              />
              <View style={styles.row}>
                <Input
                  label="Protein (g)"
                  placeholder="0"
                  value={manualEntry.protein}
                  onChangeText={(text) => setManualEntry({ ...manualEntry, protein: text })}
                  keyboardType="numeric"
                  containerStyle={{ flex: 1, marginRight: 8 }}
                />
                <Input
                  label="Carbs (g)"
                  placeholder="0"
                  value={manualEntry.carbs}
                  onChangeText={(text) => setManualEntry({ ...manualEntry, carbs: text })}
                  keyboardType="numeric"
                  containerStyle={{ flex: 1, marginLeft: 8 }}
                />
              </View>
              <Input
                label="Fat (g)"
                placeholder="0"
                value={manualEntry.fat}
                onChangeText={(text) => setManualEntry({ ...manualEntry, fat: text })}
                keyboardType="numeric"
              />

              <Button title="Log Food" onPress={logManualFood} style={{ marginTop: 8 }} />
            </KeyboardAwareScrollView>
          </View>
        </View>
      </Modal>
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
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  subtitle: {
    fontSize: 14,
    color: '#94A3B8',
    marginTop: 4,
  },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  calorieBadge: {
    backgroundColor: '#10B98120',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  calorieText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#10B981',
  },
  macroSummary: {
    marginTop: 8,
  },
  mealHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  mealTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mealTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  mealCalories: {
    fontSize: 14,
    color: '#10B981',
    fontWeight: '500',
  },
  emptyMeal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: '#334155',
    borderStyle: 'dashed',
    borderRadius: 8,
  },
  emptyMealText: {
    fontSize: 14,
    color: '#64748B',
  },
  foodItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  foodInfo: {
    flex: 1,
  },
  foodName: {
    fontSize: 14,
    fontWeight: '500',
    color: '#FFFFFF',
  },
  foodServing: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  foodNutrients: {
    alignItems: 'flex-end',
  },
  foodCalories: {
    fontSize: 14,
    fontWeight: '600',
    color: '#10B981',
  },
  foodMacros: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  macroText: {
    fontSize: 11,
    color: '#64748B',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#1E293B',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#94A3B8',
    marginBottom: 12,
  },
  mealTypeSelector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 24,
  },
  mealTypeBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
  },
  mealTypeBtnActive: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  mealTypeBtnText: {
    fontSize: 14,
    color: '#64748B',
  },
  mealTypeBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  searchContainer: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#0F172A',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#334155',
  },
  searchBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchResults: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    maxHeight: 200,
  },
  searchResultItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  searchFoodName: {
    fontSize: 14,
    color: '#FFFFFF',
  },
  searchFoodBrand: {
    fontSize: 12,
    color: '#64748B',
  },
  searchFoodCal: {
    fontSize: 14,
    color: '#10B981',
    fontWeight: '500',
  },
  row: {
    flexDirection: 'row',
  },
});
