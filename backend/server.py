from fastapi import FastAPI, APIRouter, HTTPException, Depends, Header, Response, UploadFile, File
from fastapi.security import HTTPBearer
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt
import httpx
import base64
import asyncio
import json
import random

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Config
JWT_SECRET = os.environ.get('JWT_SECRET', 'nutrios_default_secret')
JWT_ALGORITHM = "HS256"
JWT_EXPIRY_DAYS = 7

# USDA API
USDA_API_KEY = os.environ.get('USDA_API_KEY', '')
USDA_BASE_URL = "https://api.nal.usda.gov/fdc/v1"

# Emergent LLM Key
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')

# Create the main app
app = FastAPI(title="NutriOS API")

# Create routers
api_router = APIRouter(prefix="/api")
auth_router = APIRouter(prefix="/auth", tags=["Authentication"])
food_router = APIRouter(prefix="/food", tags=["Food Analysis"])
water_router = APIRouter(prefix="/water", tags=["Water Tracking"])
dashboard_router = APIRouter(prefix="/dashboard", tags=["Dashboard"])
user_router = APIRouter(prefix="/users", tags=["Users"])
fitness_router = APIRouter(prefix="/fitness", tags=["Fitness"])
meal_planner_router = APIRouter(prefix="/meal-planner", tags=["Meal Planner"])
routine_router = APIRouter(prefix="/routine", tags=["Routine"])
notifications_router = APIRouter(prefix="/notifications", tags=["Notifications"])

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# Security
security = HTTPBearer(auto_error=False)

# ==================== MODELS ====================

class UserCreate(BaseModel):
    email: str
    password: str
    name: str

class UserLogin(BaseModel):
    email: str
    password: str

class UserProfile(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    age: Optional[int] = None
    weight: Optional[float] = None
    height: Optional[float] = None
    goal: Optional[str] = "maintenance"
    allergies: List[str] = []
    diet_preferences: List[str] = []
    daily_calorie_goal: Optional[int] = 2000
    daily_water_goal: Optional[int] = 2500
    daily_steps_goal: Optional[int] = 10000
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class UserUpdate(BaseModel):
    name: Optional[str] = None
    age: Optional[int] = None
    weight: Optional[float] = None
    height: Optional[float] = None
    goal: Optional[str] = None
    allergies: Optional[List[str]] = None
    diet_preferences: Optional[List[str]] = None
    daily_calorie_goal: Optional[int] = None
    daily_water_goal: Optional[int] = None
    daily_steps_goal: Optional[int] = None

class FoodAnalyzeRequest(BaseModel):
    text: Optional[str] = None
    barcode: Optional[str] = None
    image_base64: Optional[str] = None

class NutrientInfo(BaseModel):
    name: str
    amount: float
    unit: str
    daily_value_percent: Optional[float] = None

class FoodLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    food_name: str
    serving_size: str
    servings: float = 1.0
    calories: float
    protein: float
    carbs: float
    fat: float
    fiber: Optional[float] = 0
    sugar: Optional[float] = 0
    meal_type: str = "snack"
    logged_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    analysis_data: Optional[Dict] = None

class FoodLogCreate(BaseModel):
    food_name: str
    serving_size: str
    servings: float = 1.0
    calories: float
    protein: float
    carbs: float
    fat: float
    fiber: Optional[float] = 0
    sugar: Optional[float] = 0
    meal_type: str = "snack"
    analysis_data: Optional[Dict] = None

class WaterLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    amount_ml: int
    logged_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class WaterLogCreate(BaseModel):
    amount_ml: int

# ==================== FITNESS MODELS ====================

class Exercise(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    category: str  # cardio, strength, flexibility, sports
    description: str
    calories_per_minute: float
    muscle_groups: List[str] = []

class WorkoutExercise(BaseModel):
    exercise_name: str
    sets: Optional[int] = None
    reps: Optional[int] = None
    duration_minutes: Optional[float] = None
    weight_kg: Optional[float] = None
    calories_burned: float

class WorkoutLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    workout_name: str
    exercises: List[WorkoutExercise]
    total_duration_minutes: float
    total_calories_burned: float
    notes: Optional[str] = None
    logged_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class WorkoutLogCreate(BaseModel):
    workout_name: str
    exercises: List[WorkoutExercise]
    total_duration_minutes: float
    total_calories_burned: float
    notes: Optional[str] = None

class StepsLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    steps: int
    distance_km: Optional[float] = None
    calories_burned: Optional[float] = None
    logged_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class StepsLogCreate(BaseModel):
    steps: int
    distance_km: Optional[float] = None
    calories_burned: Optional[float] = None

# ==================== MEAL PLANNER MODELS ====================

class MealPlanItem(BaseModel):
    meal_type: str  # breakfast, lunch, dinner, snack
    food_name: str
    serving_size: str
    calories: float
    protein: float
    carbs: float
    fat: float
    recipe: Optional[str] = None

class DayMealPlan(BaseModel):
    day: str  # monday, tuesday, etc.
    meals: List[MealPlanItem]
    total_calories: float
    total_protein: float
    total_carbs: float
    total_fat: float

class MealPlan(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    name: str
    week_start: str
    days: List[DayMealPlan]
    goal: str
    diet_type: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class MealPlanGenerateRequest(BaseModel):
    goal: str = "maintenance"
    diet_type: str = "balanced"
    calorie_target: int = 2000
    exclude_ingredients: List[str] = []

# ==================== ROUTINE MODELS ====================

class RoutineActivity(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    category: str  # work, health, sleep, personal, fitness
    start_time: str  # HH:MM format
    end_time: str
    priority: str = "medium"  # low, medium, high
    notes: Optional[str] = None
    is_completed: bool = False

class Routine(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    name: str
    day_of_week: Optional[str] = None  # None means daily
    activities: List[RoutineActivity]
    is_active: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class RoutineCreate(BaseModel):
    name: str
    day_of_week: Optional[str] = None
    activities: List[RoutineActivity]

class RoutineLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    routine_id: str
    date: str
    completed_activities: List[str]  # activity ids
    adherence_percent: float
    logged_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class RoutineActivityUpdate(BaseModel):
    activity_id: str
    is_completed: bool

# ==================== NOTIFICATION MODELS ====================

class NotificationSettings(BaseModel):
    user_id: str
    water_reminders: bool = True
    water_reminder_interval_hours: int = 2
    meal_reminders: bool = True
    workout_reminders: bool = True
    routine_reminders: bool = True
    morning_summary: bool = True
    evening_summary: bool = True

class NotificationSettingsUpdate(BaseModel):
    water_reminders: Optional[bool] = None
    water_reminder_interval_hours: Optional[int] = None
    meal_reminders: Optional[bool] = None
    workout_reminders: Optional[bool] = None
    routine_reminders: Optional[bool] = None
    morning_summary: Optional[bool] = None
    evening_summary: Optional[bool] = None

# ==================== HELPER FUNCTIONS ====================

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_jwt_token(user_id: str) -> str:
    expiry = datetime.now(timezone.utc) + timedelta(days=JWT_EXPIRY_DAYS)
    payload = {"user_id": user_id, "exp": expiry}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def decode_jwt_token(token: str) -> Optional[str]:
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload.get("user_id")
    except jwt.ExpiredSignatureError:
        return None
    except jwt.InvalidTokenError:
        return None

async def get_current_user(authorization: Optional[str] = Header(None)) -> dict:
    """Get current user from JWT token or session token"""
    if not authorization:
        raise HTTPException(status_code=401, detail="Authorization header required")
    
    token = authorization.replace("Bearer ", "") if authorization.startswith("Bearer ") else authorization
    
    user_id = decode_jwt_token(token)
    if user_id:
        user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
        if user:
            return user
    
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if session:
        expires_at = session.get("expires_at")
        if isinstance(expires_at, str):
            expires_at = datetime.fromisoformat(expires_at)
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at > datetime.now(timezone.utc):
            user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
            if user:
                return user
    
    raise HTTPException(status_code=401, detail="Invalid or expired token")

# ==================== USDA API FUNCTIONS ====================

async def search_usda_food(query: str) -> Optional[Dict]:
    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{USDA_BASE_URL}/foods/search",
                params={"api_key": USDA_API_KEY, "query": query, "pageSize": 5}
            )
            if response.status_code == 200:
                data = response.json()
                if data.get("foods"):
                    return data["foods"][0]
    except Exception as e:
        logger.error(f"USDA API error: {e}")
    return None

async def search_usda_barcode(barcode: str) -> Optional[Dict]:
    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{USDA_BASE_URL}/foods/search",
                params={"api_key": USDA_API_KEY, "query": barcode, "dataType": "Branded"}
            )
            if response.status_code == 200:
                data = response.json()
                if data.get("foods"):
                    return data["foods"][0]
    except Exception as e:
        logger.error(f"USDA barcode search error: {e}")
    return None

# ==================== AI ANALYSIS FUNCTIONS ====================

async def analyze_food_with_ai(food_description: str, image_base64: Optional[str] = None) -> Dict:
    """Use Gemini AI to analyze food and provide detailed nutritional info"""
    from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent
    
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"food-analysis-{uuid.uuid4()}",
            system_message="""You are NutriOS, an expert nutritional analyst with advanced food recognition capabilities. 
            When analyzing food images, carefully identify all visible food items, their approximate portions, and cooking methods.
            
            Always respond in valid JSON format with this structure:
            {
                "food_name": "Detailed name of the food/dish",
                "serving_size": "Estimated serving size (e.g., 100g, 1 cup)",
                "calories": number,
                "macronutrients": {
                    "protein": {"amount": number, "unit": "g"},
                    "carbohydrates": {"amount": number, "unit": "g"},
                    "fat": {"amount": number, "unit": "g"},
                    "fiber": {"amount": number, "unit": "g"},
                    "sugar": {"amount": number, "unit": "g"}
                },
                "micronutrients": [
                    {"name": "Vitamin C", "amount": number, "unit": "mg", "daily_value_percent": number}
                ],
                "amino_acids": [
                    {"name": "Leucine", "amount": number, "unit": "mg"}
                ],
                "fatty_acids": [
                    {"name": "Omega-3", "amount": number, "unit": "g"}
                ],
                "elemental_composition": {
                    "C": percent, "H": percent, "O": percent, "N": percent
                },
                "allergens": ["list of allergens present"],
                "health_impact": "Brief health impact summary",
                "cooking_tips": ["Optimal cooking methods"],
                "nutrient_retention_tips": ["Tips to retain nutrients"],
                "identified_ingredients": ["list of identified ingredients if image was provided"]
            }"""
        )
        
        chat.with_model("gemini", "gemini-2.0-flash")
        
        prompt = f"Analyze this food and provide complete nutritional breakdown: {food_description}"
        
        if image_base64:
            prompt = f"""Carefully analyze this food image. Identify all visible food items, estimate portions, and provide detailed nutritional information.
            Additional context: {food_description if food_description else 'No additional context provided'}
            
            Please identify each food item visible in the image and provide comprehensive nutritional analysis."""
            msg = UserMessage(
                text=prompt,
                file_contents=[ImageContent(image_base64)]
            )
        else:
            msg = UserMessage(text=prompt)
        
        response = await chat.send_message(msg)
        
        try:
            response_text = response.strip()
            if response_text.startswith("```json"):
                response_text = response_text[7:]
            if response_text.startswith("```"):
                response_text = response_text[3:]
            if response_text.endswith("```"):
                response_text = response_text[:-3]
            
            return json.loads(response_text.strip())
        except json.JSONDecodeError:
            logger.error(f"Failed to parse AI response as JSON")
            return {
                "food_name": food_description,
                "serving_size": "100g",
                "calories": 0,
                "macronutrients": {
                    "protein": {"amount": 0, "unit": "g"},
                    "carbohydrates": {"amount": 0, "unit": "g"},
                    "fat": {"amount": 0, "unit": "g"},
                    "fiber": {"amount": 0, "unit": "g"},
                    "sugar": {"amount": 0, "unit": "g"}
                },
                "micronutrients": [],
                "amino_acids": [],
                "fatty_acids": [],
                "elemental_composition": {"C": 40, "H": 6, "O": 50, "N": 4},
                "allergens": [],
                "health_impact": "Unable to analyze. Please try again.",
                "cooking_tips": [],
                "nutrient_retention_tips": []
            }
            
    except Exception as e:
        logger.error(f"AI analysis error: {e}")
        raise HTTPException(status_code=500, detail=f"AI analysis failed: {str(e)}")

async def generate_meal_plan_with_ai(user: dict, request: MealPlanGenerateRequest) -> List[DayMealPlan]:
    """Use Gemini AI to generate personalized meal plan"""
    from emergentintegrations.llm.chat import LlmChat, UserMessage
    
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"meal-plan-{uuid.uuid4()}",
            system_message="""You are NutriOS meal planner. Generate personalized weekly meal plans based on user goals and preferences.
            
            Always respond in valid JSON array format with 7 days:
            [
                {
                    "day": "monday",
                    "meals": [
                        {
                            "meal_type": "breakfast",
                            "food_name": "Oatmeal with berries",
                            "serving_size": "1 bowl (300g)",
                            "calories": 350,
                            "protein": 12,
                            "carbs": 55,
                            "fat": 8,
                            "recipe": "Brief recipe or preparation notes"
                        }
                    ],
                    "total_calories": 2000,
                    "total_protein": 100,
                    "total_carbs": 250,
                    "total_fat": 65
                }
            ]
            
            Include breakfast, lunch, dinner, and 1-2 snacks for each day."""
        )
        
        chat.with_model("gemini", "gemini-2.0-flash")
        
        allergies = user.get("allergies", [])
        diet_prefs = user.get("diet_preferences", [])
        
        prompt = f"""Generate a 7-day meal plan with these requirements:
        - Goal: {request.goal}
        - Diet type: {request.diet_type}
        - Daily calorie target: {request.calorie_target} calories
        - Allergies to avoid: {', '.join(allergies) if allergies else 'None'}
        - Diet preferences: {', '.join(diet_prefs) if diet_prefs else 'None'}
        - Ingredients to exclude: {', '.join(request.exclude_ingredients) if request.exclude_ingredients else 'None'}
        
        Create balanced, nutritious meals that are practical to prepare."""
        
        msg = UserMessage(text=prompt)
        response = await chat.send_message(msg)
        
        try:
            response_text = response.strip()
            if response_text.startswith("```json"):
                response_text = response_text[7:]
            if response_text.startswith("```"):
                response_text = response_text[3:]
            if response_text.endswith("```"):
                response_text = response_text[:-3]
            
            days_data = json.loads(response_text.strip())
            return [DayMealPlan(**day) for day in days_data]
        except json.JSONDecodeError:
            logger.error("Failed to parse meal plan response")
            raise HTTPException(status_code=500, detail="Failed to generate meal plan")
            
    except Exception as e:
        logger.error(f"Meal plan generation error: {e}")
        raise HTTPException(status_code=500, detail=f"Meal plan generation failed: {str(e)}")

def extract_nutrients_from_usda(usda_data: Dict) -> Dict:
    nutrients = {}
    food_nutrients = usda_data.get("foodNutrients", [])
    
    nutrient_map = {
        "Energy": "calories",
        "Protein": "protein",
        "Total lipid (fat)": "fat",
        "Carbohydrate, by difference": "carbs",
        "Fiber, total dietary": "fiber",
        "Sugars, total including NLEA": "sugar",
    }
    
    for nutrient in food_nutrients:
        name = nutrient.get("nutrientName", "")
        if name in nutrient_map:
            nutrients[nutrient_map[name]] = nutrient.get("value", 0)
    
    return nutrients

# ==================== AUTH ROUTES ====================

@auth_router.post("/register")
async def register(user_data: UserCreate):
    existing = await db.users.find_one({"email": user_data.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    password_hash = hash_password(user_data.password)
    
    user = {
        "user_id": user_id,
        "email": user_data.email,
        "name": user_data.name,
        "password_hash": password_hash,
        "picture": None,
        "age": None,
        "weight": None,
        "height": None,
        "goal": "maintenance",
        "allergies": [],
        "diet_preferences": [],
        "daily_calorie_goal": 2000,
        "daily_water_goal": 2500,
        "daily_steps_goal": 10000,
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.users.insert_one(user)
    token = create_jwt_token(user_id)
    
    # Initialize notification settings
    await db.notification_settings.insert_one({
        "user_id": user_id,
        "water_reminders": True,
        "water_reminder_interval_hours": 2,
        "meal_reminders": True,
        "workout_reminders": True,
        "routine_reminders": True,
        "morning_summary": True,
        "evening_summary": True
    })
    
    return {"user_id": user_id, "email": user_data.email, "name": user_data.name, "token": token}

@auth_router.post("/login")
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not user.get("password_hash"):
        raise HTTPException(status_code=401, detail="Please login with Google")
    
    if not verify_password(credentials.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_jwt_token(user["user_id"])
    return {"user_id": user["user_id"], "email": user["email"], "name": user["name"], "token": token}

@auth_router.post("/session")
async def exchange_session(session_id: str = Header(..., alias="X-Session-ID")):
    try:
        async with httpx.AsyncClient() as http_client:
            response = await http_client.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": session_id}
            )
            
            if response.status_code != 200:
                raise HTTPException(status_code=401, detail="Invalid session")
            
            session_data = response.json()
            existing_user = await db.users.find_one({"email": session_data["email"]}, {"_id": 0})
            
            if existing_user:
                user_id = existing_user["user_id"]
                await db.users.update_one(
                    {"user_id": user_id},
                    {"$set": {"name": session_data["name"], "picture": session_data.get("picture")}}
                )
            else:
                user_id = f"user_{uuid.uuid4().hex[:12]}"
                user = {
                    "user_id": user_id,
                    "email": session_data["email"],
                    "name": session_data["name"],
                    "picture": session_data.get("picture"),
                    "password_hash": None,
                    "age": None,
                    "weight": None,
                    "height": None,
                    "goal": "maintenance",
                    "allergies": [],
                    "diet_preferences": [],
                    "daily_calorie_goal": 2000,
                    "daily_water_goal": 2500,
                    "daily_steps_goal": 10000,
                    "created_at": datetime.now(timezone.utc)
                }
                await db.users.insert_one(user)
                
                await db.notification_settings.insert_one({
                    "user_id": user_id,
                    "water_reminders": True,
                    "water_reminder_interval_hours": 2,
                    "meal_reminders": True,
                    "workout_reminders": True,
                    "routine_reminders": True,
                    "morning_summary": True,
                    "evening_summary": True
                })
            
            session_token = session_data["session_token"]
            await db.user_sessions.update_one(
                {"user_id": user_id},
                {"$set": {
                    "user_id": user_id,
                    "session_token": session_token,
                    "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
                    "created_at": datetime.now(timezone.utc)
                }},
                upsert=True
            )
            
            user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password_hash": 0})
            return {**user, "session_token": session_token}
            
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Session exchange error: {e}")
        raise HTTPException(status_code=500, detail="Session exchange failed")

@auth_router.get("/me")
async def get_me(user: dict = Depends(get_current_user)):
    return {k: v for k, v in user.items() if k != "password_hash"}

@auth_router.post("/logout")
async def logout(authorization: Optional[str] = Header(None)):
    if authorization:
        token = authorization.replace("Bearer ", "") if authorization.startswith("Bearer ") else authorization
        await db.user_sessions.delete_one({"session_token": token})
    return {"message": "Logged out successfully"}

# ==================== USER ROUTES ====================

@user_router.put("/profile")
async def update_profile(update_data: UserUpdate, user: dict = Depends(get_current_user)):
    update_dict = {k: v for k, v in update_data.dict().items() if v is not None}
    if update_dict:
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": update_dict})
    updated_user = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0, "password_hash": 0})
    return updated_user

@user_router.get("/profile")
async def get_profile(user: dict = Depends(get_current_user)):
    return {k: v for k, v in user.items() if k != "password_hash"}

# ==================== FOOD ROUTES ====================

@food_router.post("/analyze")
async def analyze_food(request: FoodAnalyzeRequest, user: dict = Depends(get_current_user)):
    usda_data = None
    
    if request.barcode:
        usda_data = await search_usda_barcode(request.barcode)
    elif request.text:
        usda_data = await search_usda_food(request.text)
    
    food_description = request.text or (usda_data.get("description") if usda_data else "Unknown food")
    ai_analysis = await analyze_food_with_ai(food_description, request.image_base64)
    
    if usda_data:
        usda_nutrients = extract_nutrients_from_usda(usda_data)
        if usda_nutrients.get("calories"):
            ai_analysis["calories"] = usda_nutrients["calories"]
        if usda_nutrients.get("protein"):
            ai_analysis["macronutrients"]["protein"]["amount"] = usda_nutrients["protein"]
        if usda_nutrients.get("carbs"):
            ai_analysis["macronutrients"]["carbohydrates"]["amount"] = usda_nutrients["carbs"]
        if usda_nutrients.get("fat"):
            ai_analysis["macronutrients"]["fat"]["amount"] = usda_nutrients["fat"]
        if usda_data.get("description"):
            ai_analysis["food_name"] = usda_data["description"]
    
    user_allergens = user.get("allergies", [])
    detected_allergens = ai_analysis.get("allergens", [])
    allergen_warnings = [a for a in detected_allergens if any(ua.lower() in a.lower() for ua in user_allergens)]
    ai_analysis["allergen_warnings"] = allergen_warnings
    
    return ai_analysis

@food_router.post("/log")
async def log_food(food_log: FoodLogCreate, user: dict = Depends(get_current_user)):
    log_entry = FoodLog(user_id=user["user_id"], **food_log.dict())
    await db.food_logs.insert_one(log_entry.dict())
    return log_entry

@food_router.get("/logs")
async def get_food_logs(date: Optional[str] = None, limit: int = 50, user: dict = Depends(get_current_user)):
    query = {"user_id": user["user_id"]}
    
    if date:
        try:
            target_date = datetime.strptime(date, "%Y-%m-%d")
            start = target_date.replace(hour=0, minute=0, second=0, tzinfo=timezone.utc)
            end = target_date.replace(hour=23, minute=59, second=59, tzinfo=timezone.utc)
            query["logged_at"] = {"$gte": start, "$lte": end}
        except ValueError:
            pass
    
    logs = await db.food_logs.find(query, {"_id": 0}).sort("logged_at", -1).limit(limit).to_list(limit)
    return logs

@food_router.delete("/logs/{log_id}")
async def delete_food_log(log_id: str, user: dict = Depends(get_current_user)):
    result = await db.food_logs.delete_one({"id": log_id, "user_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Log not found")
    return {"message": "Log deleted"}

@food_router.get("/search")
async def search_food(query: str, user: dict = Depends(get_current_user)):
    try:
        async with httpx.AsyncClient() as http_client:
            response = await http_client.get(
                f"{USDA_BASE_URL}/foods/search",
                params={"api_key": USDA_API_KEY, "query": query, "pageSize": 20}
            )
            if response.status_code == 200:
                data = response.json()
                foods = []
                for food in data.get("foods", []):
                    nutrients = extract_nutrients_from_usda(food)
                    foods.append({
                        "fdc_id": food.get("fdcId"),
                        "name": food.get("description", "Unknown"),
                        "brand": food.get("brandName", ""),
                        "calories": nutrients.get("calories", 0),
                        "protein": nutrients.get("protein", 0),
                        "carbs": nutrients.get("carbs", 0),
                        "fat": nutrients.get("fat", 0),
                        "serving_size": food.get("servingSize", 100),
                        "serving_unit": food.get("servingSizeUnit", "g")
                    })
                return foods
            return []
    except Exception as e:
        logger.error(f"USDA search error: {e}")
        return []

# ==================== WATER ROUTES ====================

@water_router.post("/log")
async def log_water(water_log: WaterLogCreate, user: dict = Depends(get_current_user)):
    log_entry = WaterLog(user_id=user["user_id"], amount_ml=water_log.amount_ml)
    await db.water_logs.insert_one(log_entry.dict())
    return log_entry

@water_router.get("/logs")
async def get_water_logs(date: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {"user_id": user["user_id"]}
    
    if date:
        try:
            target_date = datetime.strptime(date, "%Y-%m-%d")
            start = target_date.replace(hour=0, minute=0, second=0, tzinfo=timezone.utc)
            end = target_date.replace(hour=23, minute=59, second=59, tzinfo=timezone.utc)
            query["logged_at"] = {"$gte": start, "$lte": end}
        except ValueError:
            pass
    
    logs = await db.water_logs.find(query, {"_id": 0}).sort("logged_at", -1).to_list(100)
    return logs

@water_router.get("/today")
async def get_today_water(user: dict = Depends(get_current_user)):
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    tomorrow = today + timedelta(days=1)
    
    logs = await db.water_logs.find({
        "user_id": user["user_id"],
        "logged_at": {"$gte": today, "$lt": tomorrow}
    }, {"_id": 0}).to_list(100)
    
    total = sum(log["amount_ml"] for log in logs)
    goal = user.get("daily_water_goal", 2500)
    
    return {
        "total_ml": total,
        "goal_ml": goal,
        "progress_percent": min(100, round((total / goal) * 100, 1)),
        "logs": logs
    }

@water_router.delete("/logs/{log_id}")
async def delete_water_log(log_id: str, user: dict = Depends(get_current_user)):
    result = await db.water_logs.delete_one({"id": log_id, "user_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Log not found")
    return {"message": "Log deleted"}

# ==================== FITNESS ROUTES ====================

@fitness_router.get("/exercises")
async def get_exercises(category: Optional[str] = None, user: dict = Depends(get_current_user)):
    """Get exercise library"""
    exercises = [
        {"id": "1", "name": "Running", "category": "cardio", "description": "Outdoor or treadmill running", "calories_per_minute": 10, "muscle_groups": ["legs", "core"]},
        {"id": "2", "name": "Walking", "category": "cardio", "description": "Brisk walking", "calories_per_minute": 4, "muscle_groups": ["legs"]},
        {"id": "3", "name": "Cycling", "category": "cardio", "description": "Stationary or outdoor cycling", "calories_per_minute": 8, "muscle_groups": ["legs", "glutes"]},
        {"id": "4", "name": "Swimming", "category": "cardio", "description": "Any swimming style", "calories_per_minute": 9, "muscle_groups": ["full body"]},
        {"id": "5", "name": "Jump Rope", "category": "cardio", "description": "Skipping rope exercise", "calories_per_minute": 12, "muscle_groups": ["legs", "arms", "core"]},
        {"id": "6", "name": "Push-ups", "category": "strength", "description": "Classic push-up exercise", "calories_per_minute": 7, "muscle_groups": ["chest", "arms", "core"]},
        {"id": "7", "name": "Squats", "category": "strength", "description": "Bodyweight or weighted squats", "calories_per_minute": 6, "muscle_groups": ["legs", "glutes"]},
        {"id": "8", "name": "Deadlifts", "category": "strength", "description": "Barbell or dumbbell deadlifts", "calories_per_minute": 8, "muscle_groups": ["back", "legs", "core"]},
        {"id": "9", "name": "Bench Press", "category": "strength", "description": "Barbell or dumbbell bench press", "calories_per_minute": 5, "muscle_groups": ["chest", "arms"]},
        {"id": "10", "name": "Pull-ups", "category": "strength", "description": "Bodyweight pull-ups", "calories_per_minute": 8, "muscle_groups": ["back", "arms"]},
        {"id": "11", "name": "Plank", "category": "strength", "description": "Core plank hold", "calories_per_minute": 4, "muscle_groups": ["core"]},
        {"id": "12", "name": "Yoga", "category": "flexibility", "description": "Various yoga poses", "calories_per_minute": 3, "muscle_groups": ["full body"]},
        {"id": "13", "name": "Stretching", "category": "flexibility", "description": "Static stretching", "calories_per_minute": 2, "muscle_groups": ["full body"]},
        {"id": "14", "name": "Basketball", "category": "sports", "description": "Playing basketball", "calories_per_minute": 8, "muscle_groups": ["full body"]},
        {"id": "15", "name": "Tennis", "category": "sports", "description": "Playing tennis", "calories_per_minute": 7, "muscle_groups": ["arms", "legs", "core"]},
        {"id": "16", "name": "HIIT", "category": "cardio", "description": "High-intensity interval training", "calories_per_minute": 14, "muscle_groups": ["full body"]},
        {"id": "17", "name": "Rowing", "category": "cardio", "description": "Rowing machine", "calories_per_minute": 9, "muscle_groups": ["back", "arms", "legs"]},
        {"id": "18", "name": "Lunges", "category": "strength", "description": "Walking or stationary lunges", "calories_per_minute": 6, "muscle_groups": ["legs", "glutes"]},
        {"id": "19", "name": "Burpees", "category": "cardio", "description": "Full-body burpee exercise", "calories_per_minute": 12, "muscle_groups": ["full body"]},
        {"id": "20", "name": "Mountain Climbers", "category": "cardio", "description": "Dynamic core exercise", "calories_per_minute": 10, "muscle_groups": ["core", "arms", "legs"]},
    ]
    
    if category:
        exercises = [e for e in exercises if e["category"] == category]
    
    return exercises

@fitness_router.post("/workouts")
async def log_workout(workout: WorkoutLogCreate, user: dict = Depends(get_current_user)):
    """Log a workout session"""
    log_entry = WorkoutLog(user_id=user["user_id"], **workout.dict())
    await db.workout_logs.insert_one(log_entry.dict())
    return log_entry

@fitness_router.get("/workouts")
async def get_workouts(date: Optional[str] = None, limit: int = 20, user: dict = Depends(get_current_user)):
    """Get workout history"""
    query = {"user_id": user["user_id"]}
    
    if date:
        try:
            target_date = datetime.strptime(date, "%Y-%m-%d")
            start = target_date.replace(hour=0, minute=0, second=0, tzinfo=timezone.utc)
            end = target_date.replace(hour=23, minute=59, second=59, tzinfo=timezone.utc)
            query["logged_at"] = {"$gte": start, "$lte": end}
        except ValueError:
            pass
    
    logs = await db.workout_logs.find(query, {"_id": 0}).sort("logged_at", -1).limit(limit).to_list(limit)
    return logs

@fitness_router.delete("/workouts/{workout_id}")
async def delete_workout(workout_id: str, user: dict = Depends(get_current_user)):
    result = await db.workout_logs.delete_one({"id": workout_id, "user_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Workout not found")
    return {"message": "Workout deleted"}

@fitness_router.post("/steps")
async def log_steps(steps_log: StepsLogCreate, user: dict = Depends(get_current_user)):
    """Log daily steps"""
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    tomorrow = today + timedelta(days=1)
    
    # Update existing or create new
    existing = await db.steps_logs.find_one({
        "user_id": user["user_id"],
        "logged_at": {"$gte": today, "$lt": tomorrow}
    })
    
    if existing:
        await db.steps_logs.update_one(
            {"id": existing["id"]},
            {"$set": {
                "steps": steps_log.steps,
                "distance_km": steps_log.distance_km,
                "calories_burned": steps_log.calories_burned or (steps_log.steps * 0.04)
            }}
        )
        return await db.steps_logs.find_one({"id": existing["id"]}, {"_id": 0})
    else:
        log_entry = StepsLog(
            user_id=user["user_id"],
            steps=steps_log.steps,
            distance_km=steps_log.distance_km or (steps_log.steps * 0.0008),
            calories_burned=steps_log.calories_burned or (steps_log.steps * 0.04)
        )
        await db.steps_logs.insert_one(log_entry.dict())
        return log_entry

@fitness_router.get("/steps/today")
async def get_today_steps(user: dict = Depends(get_current_user)):
    """Get today's steps"""
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    tomorrow = today + timedelta(days=1)
    
    log = await db.steps_logs.find_one({
        "user_id": user["user_id"],
        "logged_at": {"$gte": today, "$lt": tomorrow}
    }, {"_id": 0})
    
    goal = user.get("daily_steps_goal", 10000)
    steps = log["steps"] if log else 0
    
    return {
        "steps": steps,
        "goal": goal,
        "progress_percent": min(100, round((steps / goal) * 100, 1)),
        "distance_km": log["distance_km"] if log else 0,
        "calories_burned": log["calories_burned"] if log else 0
    }

@fitness_router.get("/summary/today")
async def get_fitness_summary_today(user: dict = Depends(get_current_user)):
    """Get today's fitness summary"""
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    tomorrow = today + timedelta(days=1)
    
    workouts = await db.workout_logs.find({
        "user_id": user["user_id"],
        "logged_at": {"$gte": today, "$lt": tomorrow}
    }, {"_id": 0}).to_list(100)
    
    steps_log = await db.steps_logs.find_one({
        "user_id": user["user_id"],
        "logged_at": {"$gte": today, "$lt": tomorrow}
    }, {"_id": 0})
    
    total_workout_minutes = sum(w.get("total_duration_minutes", 0) for w in workouts)
    total_workout_calories = sum(w.get("total_calories_burned", 0) for w in workouts)
    
    return {
        "date": today.strftime("%Y-%m-%d"),
        "workouts": workouts,
        "workout_count": len(workouts),
        "total_workout_minutes": total_workout_minutes,
        "total_workout_calories": total_workout_calories,
        "steps": steps_log["steps"] if steps_log else 0,
        "steps_goal": user.get("daily_steps_goal", 10000),
        "steps_calories": steps_log["calories_burned"] if steps_log else 0,
        "total_active_calories": total_workout_calories + (steps_log["calories_burned"] if steps_log else 0)
    }

# ==================== MEAL PLANNER ROUTES ====================

@meal_planner_router.post("/generate")
async def generate_meal_plan(request: MealPlanGenerateRequest, user: dict = Depends(get_current_user)):
    """Generate AI-powered personalized meal plan"""
    days = await generate_meal_plan_with_ai(user, request)
    
    meal_plan = MealPlan(
        user_id=user["user_id"],
        name=f"Meal Plan - {datetime.now().strftime('%B %d, %Y')}",
        week_start=datetime.now().strftime("%Y-%m-%d"),
        days=days,
        goal=request.goal,
        diet_type=request.diet_type
    )
    
    await db.meal_plans.insert_one(meal_plan.dict())
    return meal_plan

@meal_planner_router.get("/plans")
async def get_meal_plans(limit: int = 10, user: dict = Depends(get_current_user)):
    """Get user's meal plans"""
    plans = await db.meal_plans.find(
        {"user_id": user["user_id"]},
        {"_id": 0}
    ).sort("created_at", -1).limit(limit).to_list(limit)
    return plans

@meal_planner_router.get("/plans/{plan_id}")
async def get_meal_plan(plan_id: str, user: dict = Depends(get_current_user)):
    """Get specific meal plan"""
    plan = await db.meal_plans.find_one(
        {"id": plan_id, "user_id": user["user_id"]},
        {"_id": 0}
    )
    if not plan:
        raise HTTPException(status_code=404, detail="Meal plan not found")
    return plan

@meal_planner_router.delete("/plans/{plan_id}")
async def delete_meal_plan(plan_id: str, user: dict = Depends(get_current_user)):
    result = await db.meal_plans.delete_one({"id": plan_id, "user_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Meal plan not found")
    return {"message": "Meal plan deleted"}

# ==================== ROUTINE ROUTES ====================

@routine_router.post("/")
async def create_routine(routine_data: RoutineCreate, user: dict = Depends(get_current_user)):
    """Create a new routine"""
    routine = Routine(user_id=user["user_id"], **routine_data.dict())
    await db.routines.insert_one(routine.dict())
    return routine

@routine_router.get("/")
async def get_routines(user: dict = Depends(get_current_user)):
    """Get all user routines"""
    routines = await db.routines.find(
        {"user_id": user["user_id"], "is_active": True},
        {"_id": 0}
    ).to_list(100)
    return routines

@routine_router.get("/templates")
async def get_routine_templates(user: dict = Depends(get_current_user)):
    """Get pre-built routine templates"""
    templates = [
        {
            "id": "productivity",
            "name": "Productivity Routine",
            "description": "Optimize your day for maximum productivity",
            "activities": [
                {"id": "1", "name": "Morning Meditation", "category": "health", "start_time": "06:00", "end_time": "06:15", "priority": "high"},
                {"id": "2", "name": "Exercise", "category": "fitness", "start_time": "06:15", "end_time": "07:00", "priority": "high"},
                {"id": "3", "name": "Breakfast", "category": "health", "start_time": "07:00", "end_time": "07:30", "priority": "high"},
                {"id": "4", "name": "Deep Work Session 1", "category": "work", "start_time": "08:00", "end_time": "10:00", "priority": "high"},
                {"id": "5", "name": "Break", "category": "personal", "start_time": "10:00", "end_time": "10:15", "priority": "medium"},
                {"id": "6", "name": "Deep Work Session 2", "category": "work", "start_time": "10:15", "end_time": "12:00", "priority": "high"},
                {"id": "7", "name": "Lunch", "category": "health", "start_time": "12:00", "end_time": "13:00", "priority": "high"},
                {"id": "8", "name": "Meetings/Collaboration", "category": "work", "start_time": "13:00", "end_time": "15:00", "priority": "medium"},
                {"id": "9", "name": "Deep Work Session 3", "category": "work", "start_time": "15:00", "end_time": "17:00", "priority": "high"},
                {"id": "10", "name": "Evening Walk", "category": "health", "start_time": "17:30", "end_time": "18:00", "priority": "medium"},
                {"id": "11", "name": "Dinner", "category": "health", "start_time": "18:30", "end_time": "19:00", "priority": "high"},
                {"id": "12", "name": "Wind Down", "category": "personal", "start_time": "21:00", "end_time": "22:00", "priority": "medium"},
            ]
        },
        {
            "id": "fitness",
            "name": "Fitness Focused",
            "description": "For those prioritizing health and fitness",
            "activities": [
                {"id": "1", "name": "Wake Up & Hydrate", "category": "health", "start_time": "05:30", "end_time": "05:45", "priority": "high"},
                {"id": "2", "name": "Cardio Workout", "category": "fitness", "start_time": "06:00", "end_time": "07:00", "priority": "high"},
                {"id": "3", "name": "Protein Breakfast", "category": "health", "start_time": "07:15", "end_time": "07:45", "priority": "high"},
                {"id": "4", "name": "Work/Study", "category": "work", "start_time": "08:00", "end_time": "12:00", "priority": "medium"},
                {"id": "5", "name": "Lunch + Walk", "category": "health", "start_time": "12:00", "end_time": "13:00", "priority": "high"},
                {"id": "6", "name": "Work/Study", "category": "work", "start_time": "13:00", "end_time": "16:00", "priority": "medium"},
                {"id": "7", "name": "Strength Training", "category": "fitness", "start_time": "17:00", "end_time": "18:00", "priority": "high"},
                {"id": "8", "name": "Stretching/Yoga", "category": "fitness", "start_time": "18:00", "end_time": "18:30", "priority": "medium"},
                {"id": "9", "name": "Healthy Dinner", "category": "health", "start_time": "19:00", "end_time": "19:30", "priority": "high"},
                {"id": "10", "name": "Meal Prep", "category": "health", "start_time": "20:00", "end_time": "20:30", "priority": "medium"},
                {"id": "11", "name": "Sleep", "category": "sleep", "start_time": "22:00", "end_time": "05:30", "priority": "high"},
            ]
        },
        {
            "id": "student",
            "name": "Student Schedule",
            "description": "Balanced routine for students",
            "activities": [
                {"id": "1", "name": "Wake Up", "category": "personal", "start_time": "07:00", "end_time": "07:30", "priority": "high"},
                {"id": "2", "name": "Breakfast", "category": "health", "start_time": "07:30", "end_time": "08:00", "priority": "high"},
                {"id": "3", "name": "Classes/Lectures", "category": "work", "start_time": "09:00", "end_time": "12:00", "priority": "high"},
                {"id": "4", "name": "Lunch", "category": "health", "start_time": "12:00", "end_time": "13:00", "priority": "high"},
                {"id": "5", "name": "Study Session 1", "category": "work", "start_time": "13:00", "end_time": "15:00", "priority": "high"},
                {"id": "6", "name": "Break/Exercise", "category": "fitness", "start_time": "15:00", "end_time": "16:00", "priority": "medium"},
                {"id": "7", "name": "Study Session 2", "category": "work", "start_time": "16:00", "end_time": "18:00", "priority": "high"},
                {"id": "8", "name": "Dinner", "category": "health", "start_time": "18:30", "end_time": "19:00", "priority": "high"},
                {"id": "9", "name": "Free Time", "category": "personal", "start_time": "19:00", "end_time": "21:00", "priority": "low"},
                {"id": "10", "name": "Review Notes", "category": "work", "start_time": "21:00", "end_time": "22:00", "priority": "medium"},
                {"id": "11", "name": "Sleep", "category": "sleep", "start_time": "23:00", "end_time": "07:00", "priority": "high"},
            ]
        }
    ]
    return templates

@routine_router.get("/{routine_id}")
async def get_routine(routine_id: str, user: dict = Depends(get_current_user)):
    """Get specific routine"""
    routine = await db.routines.find_one(
        {"id": routine_id, "user_id": user["user_id"]},
        {"_id": 0}
    )
    if not routine:
        raise HTTPException(status_code=404, detail="Routine not found")
    return routine

@routine_router.put("/{routine_id}")
async def update_routine(routine_id: str, routine_data: RoutineCreate, user: dict = Depends(get_current_user)):
    """Update a routine"""
    update_dict = routine_data.dict()
    result = await db.routines.update_one(
        {"id": routine_id, "user_id": user["user_id"]},
        {"$set": update_dict}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Routine not found")
    
    routine = await db.routines.find_one({"id": routine_id}, {"_id": 0})
    return routine

@routine_router.delete("/{routine_id}")
async def delete_routine(routine_id: str, user: dict = Depends(get_current_user)):
    result = await db.routines.delete_one({"id": routine_id, "user_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Routine not found")
    return {"message": "Routine deleted"}

@routine_router.post("/{routine_id}/complete-activity")
async def complete_activity(routine_id: str, update: RoutineActivityUpdate, user: dict = Depends(get_current_user)):
    """Mark a routine activity as complete"""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    # Get or create today's routine log
    log = await db.routine_logs.find_one({
        "user_id": user["user_id"],
        "routine_id": routine_id,
        "date": today
    }, {"_id": 0})
    
    if not log:
        log = {
            "id": str(uuid.uuid4()),
            "user_id": user["user_id"],
            "routine_id": routine_id,
            "date": today,
            "completed_activities": [],
            "adherence_percent": 0,
            "logged_at": datetime.now(timezone.utc)
        }
        await db.routine_logs.insert_one(log)
    
    # Update completed activities
    if update.is_completed:
        if update.activity_id not in log["completed_activities"]:
            log["completed_activities"].append(update.activity_id)
    else:
        if update.activity_id in log["completed_activities"]:
            log["completed_activities"].remove(update.activity_id)
    
    # Calculate adherence
    routine = await db.routines.find_one({"id": routine_id}, {"_id": 0})
    if routine:
        total_activities = len(routine.get("activities", []))
        completed = len(log["completed_activities"])
        log["adherence_percent"] = (completed / total_activities * 100) if total_activities > 0 else 0
    
    await db.routine_logs.update_one(
        {"id": log["id"]},
        {"$set": {
            "completed_activities": log["completed_activities"],
            "adherence_percent": log["adherence_percent"]
        }}
    )
    
    # Return updated log without MongoDB-specific fields
    updated_log = await db.routine_logs.find_one({"id": log["id"]}, {"_id": 0})
    return updated_log

@routine_router.get("/{routine_id}/today")
async def get_routine_today(routine_id: str, user: dict = Depends(get_current_user)):
    """Get today's routine progress"""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    routine = await db.routines.find_one(
        {"id": routine_id, "user_id": user["user_id"]},
        {"_id": 0}
    )
    if not routine:
        raise HTTPException(status_code=404, detail="Routine not found")
    
    log = await db.routine_logs.find_one({
        "user_id": user["user_id"],
        "routine_id": routine_id,
        "date": today
    }, {"_id": 0})
    
    completed_ids = log["completed_activities"] if log else []
    
    # Mark activities as completed
    for activity in routine.get("activities", []):
        activity["is_completed"] = activity["id"] in completed_ids
    
    # Find current activity based on time
    current_time = datetime.now().strftime("%H:%M")
    current_activity = None
    next_activity = None
    
    for i, activity in enumerate(routine.get("activities", [])):
        if activity["start_time"] <= current_time <= activity["end_time"]:
            current_activity = activity
            if i + 1 < len(routine["activities"]):
                next_activity = routine["activities"][i + 1]
            break
        elif activity["start_time"] > current_time and not next_activity:
            next_activity = activity
    
    return {
        "routine": routine,
        "date": today,
        "completed_activities": completed_ids,
        "adherence_percent": log["adherence_percent"] if log else 0,
        "current_activity": current_activity,
        "next_activity": next_activity
    }

@routine_router.get("/{routine_id}/analytics")
async def get_routine_analytics(routine_id: str, days: int = 7, user: dict = Depends(get_current_user)):
    """Get routine adherence analytics"""
    start_date = datetime.now(timezone.utc) - timedelta(days=days)
    
    logs = await db.routine_logs.find({
        "user_id": user["user_id"],
        "routine_id": routine_id,
        "logged_at": {"$gte": start_date}
    }, {"_id": 0}).to_list(100)
    
    daily_adherence = {log["date"]: log["adherence_percent"] for log in logs}
    avg_adherence = sum(daily_adherence.values()) / len(daily_adherence) if daily_adherence else 0
    
    # Calculate streak
    streak = 0
    for i in range(days):
        date = (datetime.now() - timedelta(days=i)).strftime("%Y-%m-%d")
        if date in daily_adherence and daily_adherence[date] >= 80:
            streak += 1
        else:
            break
    
    return {
        "period_days": days,
        "daily_adherence": daily_adherence,
        "average_adherence": round(avg_adherence, 1),
        "current_streak": streak,
        "days_tracked": len(logs)
    }

# ==================== NOTIFICATION ROUTES ====================

@notifications_router.get("/settings")
async def get_notification_settings(user: dict = Depends(get_current_user)):
    """Get notification settings"""
    settings = await db.notification_settings.find_one(
        {"user_id": user["user_id"]}
    )
    
    if not settings:
        settings = {
            "user_id": user["user_id"],
            "water_reminders": True,
            "water_reminder_interval_hours": 2,
            "meal_reminders": True,
            "workout_reminders": True,
            "routine_reminders": True,
            "morning_summary": True,
            "evening_summary": True
        }
        await db.notification_settings.insert_one(settings)
        return settings
    
    # Remove _id field
    if "_id" in settings:
        del settings["_id"]
    
    return settings

@notifications_router.put("/settings")
async def update_notification_settings(update_data: NotificationSettingsUpdate, user: dict = Depends(get_current_user)):
    """Update notification settings"""
    update_dict = {k: v for k, v in update_data.dict().items() if v is not None}
    
    if update_dict:
        await db.notification_settings.update_one(
            {"user_id": user["user_id"]},
            {"$set": update_dict},
            upsert=True
        )
    
    settings = await db.notification_settings.find_one(
        {"user_id": user["user_id"]},
        {"_id": 0}
    )
    return settings

@notifications_router.get("/scheduled")
async def get_scheduled_notifications(user: dict = Depends(get_current_user)):
    """Get scheduled notifications for today"""
    settings = await db.notification_settings.find_one(
        {"user_id": user["user_id"]},
        {"_id": 0}
    )
    
    notifications = []
    current_hour = datetime.now().hour
    
    if settings:
        # Water reminders
        if settings.get("water_reminders"):
            interval = settings.get("water_reminder_interval_hours", 2)
            for hour in range(8, 22, interval):
                if hour > current_hour:
                    notifications.append({
                        "type": "water",
                        "title": "Hydration Reminder",
                        "body": "Time to drink some water!",
                        "scheduled_time": f"{hour:02d}:00"
                    })
        
        # Meal reminders
        if settings.get("meal_reminders"):
            meal_times = [("08:00", "breakfast"), ("12:30", "lunch"), ("19:00", "dinner")]
            for time, meal in meal_times:
                hour = int(time.split(":")[0])
                if hour > current_hour:
                    notifications.append({
                        "type": "meal",
                        "title": f"{meal.capitalize()} Reminder",
                        "body": f"Don't forget to log your {meal}!",
                        "scheduled_time": time
                    })
        
        # Workout reminder
        if settings.get("workout_reminders"):
            notifications.append({
                "type": "workout",
                "title": "Workout Reminder",
                "body": "Time for your daily exercise!",
                "scheduled_time": "17:00"
            })
        
        # Morning summary
        if settings.get("morning_summary") and current_hour < 8:
            notifications.append({
                "type": "summary",
                "title": "Good Morning!",
                "body": "Check your daily goals and plan your meals",
                "scheduled_time": "08:00"
            })
        
        # Evening summary
        if settings.get("evening_summary") and current_hour < 21:
            notifications.append({
                "type": "summary",
                "title": "Daily Summary",
                "body": "Review your progress for today",
                "scheduled_time": "21:00"
            })
    
    return notifications

# ==================== DASHBOARD ROUTES ====================

@dashboard_router.get("/today")
async def get_today_summary(user: dict = Depends(get_current_user)):
    """Get today's complete summary"""
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    tomorrow = today + timedelta(days=1)
    
    # Food logs
    food_logs = await db.food_logs.find({
        "user_id": user["user_id"],
        "logged_at": {"$gte": today, "$lt": tomorrow}
    }, {"_id": 0}).to_list(100)
    
    # Water logs
    water_logs = await db.water_logs.find({
        "user_id": user["user_id"],
        "logged_at": {"$gte": today, "$lt": tomorrow}
    }, {"_id": 0}).to_list(100)
    
    # Steps
    steps_log = await db.steps_logs.find_one({
        "user_id": user["user_id"],
        "logged_at": {"$gte": today, "$lt": tomorrow}
    }, {"_id": 0})
    
    # Workouts
    workouts = await db.workout_logs.find({
        "user_id": user["user_id"],
        "logged_at": {"$gte": today, "$lt": tomorrow}
    }, {"_id": 0}).to_list(100)
    
    # Calculate totals
    total_calories = sum(log.get("calories", 0) * log.get("servings", 1) for log in food_logs)
    total_protein = sum(log.get("protein", 0) * log.get("servings", 1) for log in food_logs)
    total_carbs = sum(log.get("carbs", 0) * log.get("servings", 1) for log in food_logs)
    total_fat = sum(log.get("fat", 0) * log.get("servings", 1) for log in food_logs)
    total_water = sum(log.get("amount_ml", 0) for log in water_logs)
    total_workout_calories = sum(w.get("total_calories_burned", 0) for w in workouts)
    
    calorie_goal = user.get("daily_calorie_goal", 2000)
    water_goal = user.get("daily_water_goal", 2500)
    steps_goal = user.get("daily_steps_goal", 10000)
    
    meals_by_type = {"breakfast": [], "lunch": [], "dinner": [], "snack": []}
    for log in food_logs:
        meal_type = log.get("meal_type", "snack")
        if meal_type in meals_by_type:
            meals_by_type[meal_type].append(log)
    
    return {
        "date": today.strftime("%Y-%m-%d"),
        "nutrition": {
            "calories": {"current": round(total_calories, 1), "goal": calorie_goal, "percent": min(100, round((total_calories / calorie_goal) * 100, 1))},
            "protein": {"current": round(total_protein, 1), "unit": "g"},
            "carbs": {"current": round(total_carbs, 1), "unit": "g"},
            "fat": {"current": round(total_fat, 1), "unit": "g"}
        },
        "hydration": {
            "current": total_water,
            "goal": water_goal,
            "percent": min(100, round((total_water / water_goal) * 100, 1))
        },
        "fitness": {
            "steps": steps_log["steps"] if steps_log else 0,
            "steps_goal": steps_goal,
            "steps_percent": min(100, round(((steps_log["steps"] if steps_log else 0) / steps_goal) * 100, 1)),
            "workouts": len(workouts),
            "calories_burned": total_workout_calories + (steps_log["calories_burned"] if steps_log else 0)
        },
        "meals": meals_by_type,
        "meals_logged": len(food_logs),
        "water_logs": len(water_logs)
    }

@dashboard_router.get("/weekly")
async def get_weekly_summary(user: dict = Depends(get_current_user)):
    """Get weekly summary"""
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    week_ago = today - timedelta(days=7)
    
    daily_summaries = []
    
    for i in range(7):
        day = week_ago + timedelta(days=i)
        next_day = day + timedelta(days=1)
        
        food_logs = await db.food_logs.find({
            "user_id": user["user_id"],
            "logged_at": {"$gte": day, "$lt": next_day}
        }, {"_id": 0}).to_list(100)
        
        water_logs = await db.water_logs.find({
            "user_id": user["user_id"],
            "logged_at": {"$gte": day, "$lt": next_day}
        }, {"_id": 0}).to_list(100)
        
        steps_log = await db.steps_logs.find_one({
            "user_id": user["user_id"],
            "logged_at": {"$gte": day, "$lt": next_day}
        }, {"_id": 0})
        
        workouts = await db.workout_logs.find({
            "user_id": user["user_id"],
            "logged_at": {"$gte": day, "$lt": next_day}
        }, {"_id": 0}).to_list(100)
        
        daily_summaries.append({
            "date": day.strftime("%Y-%m-%d"),
            "day_name": day.strftime("%a"),
            "calories": sum(log.get("calories", 0) * log.get("servings", 1) for log in food_logs),
            "protein": sum(log.get("protein", 0) * log.get("servings", 1) for log in food_logs),
            "carbs": sum(log.get("carbs", 0) * log.get("servings", 1) for log in food_logs),
            "fat": sum(log.get("fat", 0) * log.get("servings", 1) for log in food_logs),
            "water_ml": sum(log.get("amount_ml", 0) for log in water_logs),
            "steps": steps_log["steps"] if steps_log else 0,
            "workouts": len(workouts),
            "calories_burned": sum(w.get("total_calories_burned", 0) for w in workouts),
            "meals_logged": len(food_logs)
        })
    
    return {
        "period": f"{week_ago.strftime('%Y-%m-%d')} to {today.strftime('%Y-%m-%d')}",
        "daily_data": daily_summaries,
        "averages": {
            "calories": round(sum(d["calories"] for d in daily_summaries) / 7, 1),
            "protein": round(sum(d["protein"] for d in daily_summaries) / 7, 1),
            "carbs": round(sum(d["carbs"] for d in daily_summaries) / 7, 1),
            "fat": round(sum(d["fat"] for d in daily_summaries) / 7, 1),
            "water_ml": round(sum(d["water_ml"] for d in daily_summaries) / 7, 1),
            "steps": round(sum(d["steps"] for d in daily_summaries) / 7, 0),
            "calories_burned": round(sum(d["calories_burned"] for d in daily_summaries) / 7, 1)
        }
    }

@dashboard_router.get("/monthly")
async def get_monthly_summary(user: dict = Depends(get_current_user)):
    """Get monthly summary"""
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    month_ago = today - timedelta(days=30)
    
    # Get all data for the month
    food_logs = await db.food_logs.find({
        "user_id": user["user_id"],
        "logged_at": {"$gte": month_ago, "$lt": today + timedelta(days=1)}
    }, {"_id": 0}).to_list(1000)
    
    water_logs = await db.water_logs.find({
        "user_id": user["user_id"],
        "logged_at": {"$gte": month_ago, "$lt": today + timedelta(days=1)}
    }, {"_id": 0}).to_list(1000)
    
    steps_logs = await db.steps_logs.find({
        "user_id": user["user_id"],
        "logged_at": {"$gte": month_ago, "$lt": today + timedelta(days=1)}
    }, {"_id": 0}).to_list(100)
    
    workouts = await db.workout_logs.find({
        "user_id": user["user_id"],
        "logged_at": {"$gte": month_ago, "$lt": today + timedelta(days=1)}
    }, {"_id": 0}).to_list(1000)
    
    # Calculate streaks
    calorie_goal = user.get("daily_calorie_goal", 2000)
    water_goal = user.get("daily_water_goal", 2500)
    steps_goal = user.get("daily_steps_goal", 10000)
    
    # Group by date
    daily_data = {}
    for i in range(30):
        date = (month_ago + timedelta(days=i)).strftime("%Y-%m-%d")
        daily_data[date] = {"calories": 0, "water": 0, "steps": 0, "workouts": 0}
    
    for log in food_logs:
        date = log["logged_at"].strftime("%Y-%m-%d") if isinstance(log["logged_at"], datetime) else log["logged_at"][:10]
        if date in daily_data:
            daily_data[date]["calories"] += log.get("calories", 0) * log.get("servings", 1)
    
    for log in water_logs:
        date = log["logged_at"].strftime("%Y-%m-%d") if isinstance(log["logged_at"], datetime) else log["logged_at"][:10]
        if date in daily_data:
            daily_data[date]["water"] += log.get("amount_ml", 0)
    
    for log in steps_logs:
        date = log["logged_at"].strftime("%Y-%m-%d") if isinstance(log["logged_at"], datetime) else log["logged_at"][:10]
        if date in daily_data:
            daily_data[date]["steps"] = log.get("steps", 0)
    
    for log in workouts:
        date = log["logged_at"].strftime("%Y-%m-%d") if isinstance(log["logged_at"], datetime) else log["logged_at"][:10]
        if date in daily_data:
            daily_data[date]["workouts"] += 1
    
    # Calculate goals met
    days_calorie_goal_met = sum(1 for d in daily_data.values() if 0.9 * calorie_goal <= d["calories"] <= 1.1 * calorie_goal)
    days_water_goal_met = sum(1 for d in daily_data.values() if d["water"] >= water_goal)
    days_steps_goal_met = sum(1 for d in daily_data.values() if d["steps"] >= steps_goal)
    days_with_workout = sum(1 for d in daily_data.values() if d["workouts"] > 0)
    
    return {
        "period": f"{month_ago.strftime('%Y-%m-%d')} to {today.strftime('%Y-%m-%d')}",
        "totals": {
            "calories_consumed": round(sum(d["calories"] for d in daily_data.values()), 0),
            "water_consumed_liters": round(sum(d["water"] for d in daily_data.values()) / 1000, 1),
            "total_steps": sum(d["steps"] for d in daily_data.values()),
            "total_workouts": sum(d["workouts"] for d in daily_data.values()),
            "meals_logged": len(food_logs)
        },
        "averages": {
            "calories": round(sum(d["calories"] for d in daily_data.values()) / 30, 0),
            "water_ml": round(sum(d["water"] for d in daily_data.values()) / 30, 0),
            "steps": round(sum(d["steps"] for d in daily_data.values()) / 30, 0)
        },
        "goals_met": {
            "calorie_days": days_calorie_goal_met,
            "water_days": days_water_goal_met,
            "steps_days": days_steps_goal_met,
            "workout_days": days_with_workout
        },
        "daily_breakdown": [
            {"date": date, **data} for date, data in sorted(daily_data.items())
        ]
    }

# ==================== MAIN APP SETUP ====================

@api_router.get("/")
async def root():
    return {"message": "NutriOS API v2.0", "status": "healthy"}

@api_router.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.now(timezone.utc).isoformat()}

# Include all routers
api_router.include_router(auth_router)
api_router.include_router(user_router)
api_router.include_router(food_router)
api_router.include_router(water_router)
api_router.include_router(fitness_router)
api_router.include_router(meal_planner_router)
api_router.include_router(routine_router)
api_router.include_router(notifications_router)
api_router.include_router(dashboard_router)

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
