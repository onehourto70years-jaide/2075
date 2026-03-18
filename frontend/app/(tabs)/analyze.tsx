import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { foodApi } from '../../src/utils/api';
import { FoodAnalysis } from '../../src/types';
import { Card } from '../../src/components/Card';
import { Button } from '../../src/components/Button';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';

export default function AnalyzeScreen() {
  const [activeTab, setActiveTab] = useState<'text' | 'image' | 'barcode'>('text');
  const [textInput, setTextInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<FoodAnalysis | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [showCamera, setShowCamera] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');

  const analyzeText = async () => {
    if (!textInput.trim()) {
      Alert.alert('Error', 'Please enter a food description');
      return;
    }

    setLoading(true);
    setResult(null);
    try {
      const data = await foodApi.analyze({ text: textInput.trim() });
      setResult(data);
    } catch (error: any) {
      Alert.alert('Analysis Failed', error.message || 'Could not analyze food');
    } finally {
      setLoading(false);
    }
  };

  const analyzeImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please allow access to your photos');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      base64: true,
      quality: 0.7,
    });

    if (!result.canceled && result.assets[0].base64) {
      setLoading(true);
      setResult(null);
      try {
        const data = await foodApi.analyze({
          text: 'Analyze this food image',
          image_base64: result.assets[0].base64,
        });
        setResult(data);
      } catch (error: any) {
        Alert.alert('Analysis Failed', error.message || 'Could not analyze image');
      } finally {
        setLoading(false);
      }
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please allow camera access');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      base64: true,
      quality: 0.7,
    });

    if (!result.canceled && result.assets[0].base64) {
      setLoading(true);
      setResult(null);
      try {
        const data = await foodApi.analyze({
          text: 'Analyze this food image',
          image_base64: result.assets[0].base64,
        });
        setResult(data);
      } catch (error: any) {
        Alert.alert('Analysis Failed', error.message || 'Could not analyze image');
      } finally {
        setLoading(false);
      }
    }
  };

  const analyzeBarcode = async () => {
    if (!barcodeInput.trim()) {
      Alert.alert('Error', 'Please enter a barcode');
      return;
    }

    setLoading(true);
    setResult(null);
    try {
      const data = await foodApi.analyze({ barcode: barcodeInput.trim() });
      setResult(data);
    } catch (error: any) {
      Alert.alert('Analysis Failed', error.message || 'Could not find product');
    } finally {
      setLoading(false);
    }
  };

  const handleLogFood = async () => {
    if (!result) return;

    try {
      await foodApi.logFood({
        food_name: result.food_name,
        serving_size: result.serving_size,
        calories: result.calories,
        protein: result.macronutrients?.protein?.amount || 0,
        carbs: result.macronutrients?.carbohydrates?.amount || 0,
        fat: result.macronutrients?.fat?.amount || 0,
        fiber: result.macronutrients?.fiber?.amount || 0,
        sugar: result.macronutrients?.sugar?.amount || 0,
        meal_type: 'snack',
        analysis_data: result,
      });
      Alert.alert('Success', 'Food logged successfully!');
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to log food');
    }
  };

  const renderInputSection = () => {
    switch (activeTab) {
      case 'text':
        return (
          <Card>
            <Text style={styles.inputLabel}>Describe your food</Text>
            <TextInput
              style={styles.textInput}
              placeholder="e.g., chicken rice with broccoli, grilled salmon with vegetables..."
              placeholderTextColor="#64748B"
              value={textInput}
              onChangeText={setTextInput}
              multiline
              numberOfLines={3}
            />
            <Button title="Analyze Food" onPress={analyzeText} loading={loading} />
          </Card>
        );

      case 'image':
        return (
          <Card>
            <Text style={styles.inputLabel}>Capture or upload food image</Text>
            <View style={styles.imageButtons}>
              <TouchableOpacity style={styles.imageBtn} onPress={takePhoto}>
                <Ionicons name="camera" size={32} color="#10B981" />
                <Text style={styles.imageBtnText}>Take Photo</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.imageBtn} onPress={analyzeImage}>
                <Ionicons name="images" size={32} color="#3B82F6" />
                <Text style={styles.imageBtnText}>Choose Photo</Text>
              </TouchableOpacity>
            </View>
          </Card>
        );

      case 'barcode':
        return (
          <Card>
            <Text style={styles.inputLabel}>Enter barcode number</Text>
            <TextInput
              style={styles.barcodeInput}
              placeholder="Enter barcode number"
              placeholderTextColor="#64748B"
              value={barcodeInput}
              onChangeText={setBarcodeInput}
              keyboardType="number-pad"
            />
            <Button title="Search Product" onPress={analyzeBarcode} loading={loading} />
          </Card>
        );
    }
  };

  const renderResult = () => {
    if (!result) return null;

    return (
      <View style={styles.resultContainer}>
        {/* Allergen Warnings */}
        {result.allergen_warnings && result.allergen_warnings.length > 0 && (
          <Card style={styles.warningCard}>
            <View style={styles.warningHeader}>
              <Ionicons name="warning" size={24} color="#EF4444" />
              <Text style={styles.warningTitle}>Allergen Warning!</Text>
            </View>
            <Text style={styles.warningText}>
              Contains: {result.allergen_warnings.join(', ')}
            </Text>
          </Card>
        )}

        {/* Basic Info */}
        <Card>
          <Text style={styles.foodName}>{result.food_name}</Text>
          <Text style={styles.servingSize}>Serving: {result.serving_size}</Text>
          
          <View style={styles.calorieBox}>
            <Text style={styles.calorieValue}>{Math.round(result.calories)}</Text>
            <Text style={styles.calorieLabel}>Calories</Text>
          </View>
        </Card>

        {/* Macronutrients */}
        <Card title="Macronutrients">
          <View style={styles.macroGrid}>
            <View style={styles.macroItem}>
              <Text style={[styles.macroValue, { color: '#F59E0B' }]}>
                {result.macronutrients?.protein?.amount?.toFixed(1) || 0}g
              </Text>
              <Text style={styles.macroLabel}>Protein</Text>
            </View>
            <View style={styles.macroItem}>
              <Text style={[styles.macroValue, { color: '#3B82F6' }]}>
                {result.macronutrients?.carbohydrates?.amount?.toFixed(1) || 0}g
              </Text>
              <Text style={styles.macroLabel}>Carbs</Text>
            </View>
            <View style={styles.macroItem}>
              <Text style={[styles.macroValue, { color: '#EF4444' }]}>
                {result.macronutrients?.fat?.amount?.toFixed(1) || 0}g
              </Text>
              <Text style={styles.macroLabel}>Fat</Text>
            </View>
            <View style={styles.macroItem}>
              <Text style={[styles.macroValue, { color: '#10B981' }]}>
                {result.macronutrients?.fiber?.amount?.toFixed(1) || 0}g
              </Text>
              <Text style={styles.macroLabel}>Fiber</Text>
            </View>
          </View>
        </Card>

        {/* Elemental Composition */}
        {result.elemental_composition && Object.keys(result.elemental_composition).length > 0 && (
          <Card title="Elemental Composition">
            <View style={styles.elementGrid}>
              {Object.entries(result.elemental_composition).map(([element, percent]) => (
                <View key={element} style={styles.elementItem}>
                  <View style={styles.elementCircle}>
                    <Text style={styles.elementSymbol}>{element}</Text>
                  </View>
                  <Text style={styles.elementPercent}>{typeof percent === 'number' ? percent.toFixed(1) : percent}%</Text>
                </View>
              ))}
            </View>
          </Card>
        )}

        {/* Micronutrients */}
        {result.micronutrients && result.micronutrients.length > 0 && (
          <Card title="Micronutrients">
            {result.micronutrients.slice(0, 6).map((nutrient, index) => (
              <View key={index} style={styles.nutrientRow}>
                <Text style={styles.nutrientName}>{nutrient.name}</Text>
                <Text style={styles.nutrientValue}>
                  {nutrient.amount} {nutrient.unit}
                  {nutrient.daily_value_percent && (
                    <Text style={styles.dvPercent}> ({nutrient.daily_value_percent}% DV)</Text>
                  )}
                </Text>
              </View>
            ))}
          </Card>
        )}

        {/* Health Impact */}
        {result.health_impact && (
          <Card title="Health Impact">
            <Text style={styles.healthText}>{result.health_impact}</Text>
          </Card>
        )}

        {/* Cooking Tips */}
        {result.cooking_tips && result.cooking_tips.length > 0 && (
          <Card title="Cooking Tips">
            {result.cooking_tips.map((tip, index) => (
              <View key={index} style={styles.tipRow}>
                <Ionicons name="checkmark-circle" size={18} color="#10B981" />
                <Text style={styles.tipText}>{tip}</Text>
              </View>
            ))}
          </Card>
        )}

        {/* Allergens */}
        {result.allergens && result.allergens.length > 0 && (
          <Card title="Allergens Present">
            <View style={styles.allergenList}>
              {result.allergens.map((allergen, index) => (
                <View key={index} style={styles.allergenTag}>
                  <Text style={styles.allergenText}>{allergen}</Text>
                </View>
              ))}
            </View>
          </Card>
        )}

        {/* Log Food Button */}
        <Button
          title="Log This Food"
          onPress={handleLogFood}
          style={{ marginTop: 8, marginBottom: 32 }}
        />
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAwareScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Food Analyzer</Text>
        <Text style={styles.subtitle}>Get detailed nutritional breakdown</Text>

        {/* Tabs */}
        <View style={styles.tabs}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'text' && styles.activeTab]}
            onPress={() => setActiveTab('text')}
          >
            <Ionicons
              name="text"
              size={20}
              color={activeTab === 'text' ? '#10B981' : '#64748B'}
            />
            <Text style={[styles.tabText, activeTab === 'text' && styles.activeTabText]}>
              Text
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'image' && styles.activeTab]}
            onPress={() => setActiveTab('image')}
          >
            <Ionicons
              name="image"
              size={20}
              color={activeTab === 'image' ? '#10B981' : '#64748B'}
            />
            <Text style={[styles.tabText, activeTab === 'image' && styles.activeTabText]}>
              Image
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'barcode' && styles.activeTab]}
            onPress={() => setActiveTab('barcode')}
          >
            <Ionicons
              name="barcode"
              size={20}
              color={activeTab === 'barcode' ? '#10B981' : '#64748B'}
            />
            <Text style={[styles.tabText, activeTab === 'barcode' && styles.activeTabText]}>
              Barcode
            </Text>
          </TouchableOpacity>
        </View>

        {renderInputSection()}

        {loading && (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#10B981" />
            <Text style={styles.loadingText}>Analyzing food...</Text>
          </View>
        )}

        {renderResult()}
      </KeyboardAwareScrollView>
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
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#1E293B',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    gap: 6,
    borderRadius: 8,
  },
  activeTab: {
    backgroundColor: '#334155',
  },
  tabText: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
  },
  activeTabText: {
    color: '#10B981',
  },
  inputLabel: {
    fontSize: 14,
    color: '#94A3B8',
    marginBottom: 12,
  },
  textInput: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#334155',
    minHeight: 100,
    textAlignVertical: 'top',
    marginBottom: 16,
  },
  barcodeInput: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 16,
    fontSize: 18,
    color: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 16,
    textAlign: 'center',
    letterSpacing: 2,
  },
  imageButtons: {
    flexDirection: 'row',
    gap: 16,
  },
  imageBtn: {
    flex: 1,
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
    borderStyle: 'dashed',
  },
  imageBtnText: {
    fontSize: 14,
    color: '#94A3B8',
    marginTop: 8,
  },
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  loadingText: {
    fontSize: 14,
    color: '#94A3B8',
    marginTop: 12,
  },
  resultContainer: {
    marginTop: 8,
  },
  warningCard: {
    backgroundColor: '#7F1D1D',
    borderColor: '#EF4444',
    borderWidth: 1,
  },
  warningHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  warningTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FECACA',
  },
  warningText: {
    fontSize: 14,
    color: '#FCA5A5',
  },
  foodName: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  servingSize: {
    fontSize: 14,
    color: '#94A3B8',
    marginBottom: 16,
  },
  calorieBox: {
    backgroundColor: '#10B98120',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  calorieValue: {
    fontSize: 36,
    fontWeight: '700',
    color: '#10B981',
  },
  calorieLabel: {
    fontSize: 14,
    color: '#10B981',
  },
  macroGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  macroItem: {
    alignItems: 'center',
  },
  macroValue: {
    fontSize: 20,
    fontWeight: '700',
  },
  macroLabel: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
  },
  elementGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  elementItem: {
    alignItems: 'center',
  },
  elementCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  elementSymbol: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  elementPercent: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
  },
  nutrientRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  nutrientName: {
    fontSize: 14,
    color: '#FFFFFF',
  },
  nutrientValue: {
    fontSize: 14,
    color: '#94A3B8',
  },
  dvPercent: {
    color: '#10B981',
  },
  healthText: {
    fontSize: 14,
    color: '#94A3B8',
    lineHeight: 22,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  tipText: {
    flex: 1,
    fontSize: 14,
    color: '#94A3B8',
    lineHeight: 20,
  },
  allergenList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  allergenTag: {
    backgroundColor: '#F59E0B20',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  allergenText: {
    fontSize: 12,
    color: '#F59E0B',
    fontWeight: '500',
  },
});
