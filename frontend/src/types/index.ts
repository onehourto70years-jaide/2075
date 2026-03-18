export interface User {
  user_id: string;
  email: string;
  name: string;
  picture?: string;
  age?: number;
  weight?: number;
  height?: number;
  goal?: string;
  allergies: string[];
  diet_preferences: string[];
  daily_calorie_goal: number;
  daily_water_goal: number;
}

export interface FoodLog {
  id: string;
  user_id: string;
  food_name: string;
  serving_size: string;
  servings: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  sugar?: number;
  meal_type: string;
  logged_at: string;
  analysis_data?: any;
}

export interface WaterLog {
  id: string;
  user_id: string;
  amount_ml: number;
  logged_at: string;
}

export interface FoodAnalysis {
  food_name: string;
  serving_size: string;
  calories: number;
  macronutrients: {
    protein: { amount: number; unit: string };
    carbohydrates: { amount: number; unit: string };
    fat: { amount: number; unit: string };
    fiber: { amount: number; unit: string };
    sugar: { amount: number; unit: string };
  };
  micronutrients: Array<{ name: string; amount: number; unit: string; daily_value_percent?: number }>;
  amino_acids: Array<{ name: string; amount: number; unit: string }>;
  fatty_acids: Array<{ name: string; amount: number; unit: string }>;
  elemental_composition: Record<string, number>;
  allergens: string[];
  allergen_warnings?: string[];
  health_impact: string;
  cooking_tips: string[];
  nutrient_retention_tips: string[];
}

export interface DailySummary {
  date: string;
  nutrition: {
    calories: { current: number; goal: number; percent: number };
    protein: { current: number; unit: string };
    carbs: { current: number; unit: string };
    fat: { current: number; unit: string };
  };
  hydration: {
    current: number;
    goal: number;
    percent: number;
  };
  meals: Record<string, FoodLog[]>;
  meals_logged: number;
  water_logs: number;
}

export interface WeeklySummary {
  period: string;
  daily_data: Array<{
    date: string;
    day_name: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    water_ml: number;
    meals_logged: number;
  }>;
  averages: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    water_ml: number;
  };
}
