import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../src/store/authStore';
import { Card } from '../../src/components/Card';
import { Button } from '../../src/components/Button';
import { Input } from '../../src/components/Input';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';

const GOALS = [
  { id: 'weight_loss', label: 'Lose Weight', icon: 'trending-down' },
  { id: 'weight_gain', label: 'Gain Weight', icon: 'trending-up' },
  { id: 'maintenance', label: 'Maintain Weight', icon: 'fitness' },
];

const DIETS = ['Vegetarian', 'Vegan', 'Keto', 'Paleo', 'Mediterranean', 'Gluten-Free', 'Dairy-Free', 'Low-Carb'];
const ALLERGENS = ['Gluten', 'Dairy', 'Nuts', 'Soy', 'Shellfish', 'Eggs', 'Fish', 'Peanuts'];

export default function ProfileScreen() {
  const router = useRouter();
  const { user, logout, updateProfile } = useAuthStore();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    name: user?.name || '',
    age: user?.age?.toString() || '',
    weight: user?.weight?.toString() || '',
    height: user?.height?.toString() || '',
    goal: user?.goal || 'maintenance',
    daily_calorie_goal: user?.daily_calorie_goal?.toString() || '2000',
    daily_water_goal: user?.daily_water_goal?.toString() || '2500',
    daily_steps_goal: user?.daily_steps_goal?.toString() || '10000',
    allergies: user?.allergies || [],
    diet_preferences: user?.diet_preferences || [],
  });

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateProfile({
        name: formData.name,
        age: formData.age ? parseInt(formData.age) : undefined,
        weight: formData.weight ? parseFloat(formData.weight) : undefined,
        height: formData.height ? parseFloat(formData.height) : undefined,
        goal: formData.goal,
        daily_calorie_goal: parseInt(formData.daily_calorie_goal) || 2000,
        daily_water_goal: parseInt(formData.daily_water_goal) || 2500,
        daily_steps_goal: parseInt(formData.daily_steps_goal) || 10000,
        allergies: formData.allergies,
        diet_preferences: formData.diet_preferences,
      });
      setEditing(false);
      Alert.alert('Success', 'Profile updated successfully!');
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/(auth)/login');
        },
      },
    ]);
  };

  const toggleAllergen = (allergen: string) => {
    setFormData((prev) => ({
      ...prev,
      allergies: prev.allergies.includes(allergen)
        ? prev.allergies.filter((a) => a !== allergen)
        : [...prev.allergies, allergen],
    }));
  };

  const toggleDiet = (diet: string) => {
    setFormData((prev) => ({
      ...prev,
      diet_preferences: prev.diet_preferences.includes(diet)
        ? prev.diet_preferences.filter((d) => d !== diet)
        : [...prev.diet_preferences, diet],
    }));
  };

  const menuItems = [
    { icon: 'scan', label: 'Food Analyzer', route: '/(tabs)/analyze', color: '#10B981' },
    { icon: 'water', label: 'Water Tracker', route: '/(tabs)/water', color: '#3B82F6' },
    { icon: 'restaurant', label: 'Meal Planner', route: '/(tabs)/meal-planner', color: '#F59E0B' },
    { icon: 'stats-chart', label: 'Analytics', route: '/(tabs)/analytics', color: '#8B5CF6' },
    { icon: 'notifications', label: 'Notifications', route: '/(tabs)/notifications', color: '#EC4899' },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAwareScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.title}>More</Text>
          {!editing ? (
            <TouchableOpacity style={styles.editBtn} onPress={() => setEditing(true)}>
              <Ionicons name="pencil" size={20} color="#10B981" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.editBtn} onPress={() => setEditing(false)}>
              <Ionicons name="close" size={20} color="#EF4444" />
            </TouchableOpacity>
          )}
        </View>

        {/* User Info Card */}
        <Card>
          <View style={styles.userInfo}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {user?.name?.charAt(0)?.toUpperCase() || 'U'}
              </Text>
            </View>
            <View style={styles.userDetails}>
              <Text style={styles.userName}>{user?.name || 'User'}</Text>
              <Text style={styles.userEmail}>{user?.email || ''}</Text>
            </View>
          </View>
        </Card>

        {/* Quick Menu */}
        {!editing && (
          <Card title="Quick Access">
            {menuItems.map((item) => (
              <TouchableOpacity
                key={item.route}
                style={styles.menuItem}
                onPress={() => router.push(item.route as any)}
              >
                <View style={[styles.menuIcon, { backgroundColor: `${item.color}20` }]}>
                  <Ionicons name={item.icon as any} size={20} color={item.color} />
                </View>
                <Text style={styles.menuLabel}>{item.label}</Text>
                <Ionicons name="chevron-forward" size={20} color="#64748B" />
              </TouchableOpacity>
            ))}
          </Card>
        )}

        {editing ? (
          <>
            {/* Edit Personal Info */}
            <Card title="Personal Information">
              <Input
                label="Name"
                value={formData.name}
                onChangeText={(text) => setFormData({ ...formData, name: text })}
              />
              <View style={styles.row}>
                <Input
                  label="Age"
                  value={formData.age}
                  onChangeText={(text) => setFormData({ ...formData, age: text })}
                  keyboardType="numeric"
                  containerStyle={{ flex: 1, marginRight: 8 }}
                />
                <Input
                  label="Weight (kg)"
                  value={formData.weight}
                  onChangeText={(text) => setFormData({ ...formData, weight: text })}
                  keyboardType="numeric"
                  containerStyle={{ flex: 1, marginLeft: 8 }}
                />
              </View>
              <Input
                label="Height (cm)"
                value={formData.height}
                onChangeText={(text) => setFormData({ ...formData, height: text })}
                keyboardType="numeric"
              />
            </Card>

            {/* Goals */}
            <Card title="Your Goal">
              <View style={styles.goalsGrid}>
                {GOALS.map((goal) => (
                  <TouchableOpacity
                    key={goal.id}
                    style={[styles.goalBtn, formData.goal === goal.id && styles.goalBtnActive]}
                    onPress={() => setFormData({ ...formData, goal: goal.id })}
                  >
                    <Ionicons
                      name={goal.icon as any}
                      size={24}
                      color={formData.goal === goal.id ? '#FFFFFF' : '#64748B'}
                    />
                    <Text style={[styles.goalText, formData.goal === goal.id && styles.goalTextActive]}>
                      {goal.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </Card>

            {/* Daily Goals */}
            <Card title="Daily Goals">
              <Input
                label="Calorie Goal (kcal)"
                value={formData.daily_calorie_goal}
                onChangeText={(text) => setFormData({ ...formData, daily_calorie_goal: text })}
                keyboardType="numeric"
              />
              <Input
                label="Water Goal (ml)"
                value={formData.daily_water_goal}
                onChangeText={(text) => setFormData({ ...formData, daily_water_goal: text })}
                keyboardType="numeric"
              />
              <Input
                label="Steps Goal"
                value={formData.daily_steps_goal}
                onChangeText={(text) => setFormData({ ...formData, daily_steps_goal: text })}
                keyboardType="numeric"
              />
            </Card>

            {/* Allergies */}
            <Card title="Allergies">
              <Text style={styles.cardSubtitle}>Select any food allergies</Text>
              <View style={styles.tagsContainer}>
                {ALLERGENS.map((allergen) => (
                  <TouchableOpacity
                    key={allergen}
                    style={[styles.tag, formData.allergies.includes(allergen) && styles.tagActive]}
                    onPress={() => toggleAllergen(allergen)}
                  >
                    <Text style={[styles.tagText, formData.allergies.includes(allergen) && styles.tagTextActive]}>
                      {allergen}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </Card>

            {/* Diet Preferences */}
            <Card title="Diet Preferences">
              <Text style={styles.cardSubtitle}>Select your dietary preferences</Text>
              <View style={styles.tagsContainer}>
                {DIETS.map((diet) => (
                  <TouchableOpacity
                    key={diet}
                    style={[styles.tag, formData.diet_preferences.includes(diet) && styles.tagActive]}
                    onPress={() => toggleDiet(diet)}
                  >
                    <Text style={[styles.tagText, formData.diet_preferences.includes(diet) && styles.tagTextActive]}>
                      {diet}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </Card>

            <Button title="Save Changes" onPress={handleSave} loading={saving} />
          </>
        ) : (
          <>
            {/* View Mode */}
            <Card title="Personal Information">
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Age</Text>
                <Text style={styles.infoValue}>{user?.age || '-'}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Weight</Text>
                <Text style={styles.infoValue}>{user?.weight ? `${user.weight} kg` : '-'}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Height</Text>
                <Text style={styles.infoValue}>{user?.height ? `${user.height} cm` : '-'}</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Goal</Text>
                <Text style={styles.infoValue}>
                  {GOALS.find((g) => g.id === user?.goal)?.label || 'Maintain Weight'}
                </Text>
              </View>
            </Card>

            <Card title="Daily Goals">
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Calorie Goal</Text>
                <Text style={styles.infoValue}>{user?.daily_calorie_goal || 2000} kcal</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Water Goal</Text>
                <Text style={styles.infoValue}>{user?.daily_water_goal || 2500} ml</Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Steps Goal</Text>
                <Text style={styles.infoValue}>{user?.daily_steps_goal || 10000} steps</Text>
              </View>
            </Card>

            {user?.allergies && user.allergies.length > 0 && (
              <Card title="Allergies">
                <View style={styles.tagsContainer}>
                  {user.allergies.map((allergen) => (
                    <View key={allergen} style={[styles.tag, styles.tagActive]}>
                      <Text style={styles.tagTextActive}>{allergen}</Text>
                    </View>
                  ))}
                </View>
              </Card>
            )}

            {user?.diet_preferences && user.diet_preferences.length > 0 && (
              <Card title="Diet Preferences">
                <View style={styles.tagsContainer}>
                  {user.diet_preferences.map((diet) => (
                    <View key={diet} style={[styles.tag, styles.tagActive]}>
                      <Text style={styles.tagTextActive}>{diet}</Text>
                    </View>
                  ))}
                </View>
              </Card>
            )}
          </>
        )}

        {/* Logout Button */}
        <Button
          title="Logout"
          variant="danger"
          onPress={handleLogout}
          style={{ marginTop: 8, marginBottom: 32 }}
        />
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F172A' },
  scrollView: { flex: 1 },
  content: { padding: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  title: { fontSize: 28, fontWeight: '700', color: '#FFFFFF' },
  editBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1E293B', alignItems: 'center', justifyContent: 'center' },
  userInfo: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#10B98120', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 28, fontWeight: '700', color: '#10B981' },
  userDetails: { flex: 1 },
  userName: { fontSize: 20, fontWeight: '700', color: '#FFFFFF' },
  userEmail: { fontSize: 14, color: '#94A3B8', marginTop: 4 },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#334155' },
  menuIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  menuLabel: { flex: 1, fontSize: 15, color: '#FFFFFF' },
  row: { flexDirection: 'row' },
  goalsGrid: { gap: 12 },
  goalBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, backgroundColor: '#0F172A', borderRadius: 12, borderWidth: 1, borderColor: '#334155' },
  goalBtnActive: { backgroundColor: '#10B981', borderColor: '#10B981' },
  goalText: { fontSize: 16, color: '#64748B' },
  goalTextActive: { color: '#FFFFFF', fontWeight: '600' },
  cardSubtitle: { fontSize: 12, color: '#64748B', marginBottom: 12 },
  tagsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#0F172A', borderWidth: 1, borderColor: '#334155' },
  tagActive: { backgroundColor: '#10B981', borderColor: '#10B981' },
  tagText: { fontSize: 14, color: '#64748B' },
  tagTextActive: { color: '#FFFFFF', fontWeight: '500' },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#334155' },
  infoLabel: { fontSize: 14, color: '#94A3B8' },
  infoValue: { fontSize: 14, fontWeight: '600', color: '#FFFFFF' },
});
