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
    goal: Optional[str] = "maintenance"  # weight_loss, weight_gain, maintenance
    allergies: List[str] = []
    diet_preferences: List[str] = []  # vegetarian, vegan, keto, etc.
    daily_calorie_goal: Optional[int] = 2000
    daily_water_goal: Optional[int] = 2500  # ml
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

class FoodAnalyzeRequest(BaseModel):
    text: Optional[str] = None
    barcode: Optional[str] = None
    image_base64: Optional[str] = None

class NutrientInfo(BaseModel):
    name: str
    amount: float
    unit: str
    daily_value_percent: Optional[float] = None

class FoodAnalysisResult(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    food_name: str
    serving_size: str
    calories: float
    macronutrients: Dict[str, Any]
    micronutrients: List[NutrientInfo]
    amino_acids: List[NutrientInfo]
    fatty_acids: List[NutrientInfo]
    elemental_composition: Dict[str, float]
    allergens: List[str]
    health_impact: str
    cooking_tips: List[str]
    nutrient_retention_tips: List[str]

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
    meal_type: str = "snack"  # breakfast, lunch, dinner, snack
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

class DailySummary(BaseModel):
    date: str
    total_calories: float
    total_protein: float
    total_carbs: float
    total_fat: float
    total_water_ml: int
    calorie_goal: int
    water_goal: int
    meals_logged: int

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
    
    # Try JWT token first
    user_id = decode_jwt_token(token)
    if user_id:
        user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
        if user:
            return user
    
    # Try session token (for Google OAuth)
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
    """Search USDA database for food"""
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

async def get_usda_food_details(fdc_id: int) -> Optional[Dict]:
    """Get detailed food info from USDA"""
    try:
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{USDA_BASE_URL}/food/{fdc_id}",
                params={"api_key": USDA_API_KEY}
            )
            if response.status_code == 200:
                return response.json()
    except Exception as e:
        logger.error(f"USDA API error: {e}")
    return None

async def search_usda_barcode(barcode: str) -> Optional[Dict]:
    """Search USDA database by barcode"""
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
            system_message="""You are NutriOS, an expert nutritional analyst. Analyze food and provide detailed nutritional information.
            
            Always respond in valid JSON format with this structure:
            {
                "food_name": "Name of the food",
                "serving_size": "100g or appropriate serving",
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
                "nutrient_retention_tips": ["Tips to retain nutrients"]
            }"""
        )
        
        chat.with_model("gemini", "gemini-2.0-flash")
        
        prompt = f"Analyze this food and provide complete nutritional breakdown: {food_description}"
        
        if image_base64:
            msg = UserMessage(
                text=prompt + "\n\nAlso analyze the food shown in this image.",
                file_contents=[ImageContent(image_base64)]
            )
        else:
            msg = UserMessage(text=prompt)
        
        response = await chat.send_message(msg)
        
        # Parse JSON from response
        try:
            # Try to extract JSON from the response
            response_text = response.strip()
            if response_text.startswith("```json"):
                response_text = response_text[7:]
            if response_text.startswith("```"):
                response_text = response_text[3:]
            if response_text.endswith("```"):
                response_text = response_text[:-3]
            
            return json.loads(response_text.strip())
        except json.JSONDecodeError:
            logger.error(f"Failed to parse AI response as JSON: {response[:200]}")
            # Return a default structure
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

def extract_nutrients_from_usda(usda_data: Dict) -> Dict:
    """Extract and format nutrients from USDA data"""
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
    """Register a new user with email/password"""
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
        "created_at": datetime.now(timezone.utc)
    }
    
    await db.users.insert_one(user)
    token = create_jwt_token(user_id)
    
    return {
        "user_id": user_id,
        "email": user_data.email,
        "name": user_data.name,
        "token": token
    }

@auth_router.post("/login")
async def login(credentials: UserLogin):
    """Login with email/password"""
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    if not user.get("password_hash"):
        raise HTTPException(status_code=401, detail="Please login with Google")
    
    if not verify_password(credentials.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_jwt_token(user["user_id"])
    
    return {
        "user_id": user["user_id"],
        "email": user["email"],
        "name": user["name"],
        "token": token
    }

@auth_router.post("/session")
async def exchange_session(session_id: str = Header(..., alias="X-Session-ID")):
    """Exchange Emergent OAuth session_id for session data"""
    try:
        async with httpx.AsyncClient() as http_client:
            response = await http_client.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": session_id}
            )
            
            if response.status_code != 200:
                raise HTTPException(status_code=401, detail="Invalid session")
            
            session_data = response.json()
            
            # Check if user exists
            existing_user = await db.users.find_one({"email": session_data["email"]}, {"_id": 0})
            
            if existing_user:
                user_id = existing_user["user_id"]
                # Update user info
                await db.users.update_one(
                    {"user_id": user_id},
                    {"$set": {
                        "name": session_data["name"],
                        "picture": session_data.get("picture")
                    }}
                )
            else:
                # Create new user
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
                    "created_at": datetime.now(timezone.utc)
                }
                await db.users.insert_one(user)
            
            # Store session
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
            
            return {
                **user,
                "session_token": session_token
            }
            
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Session exchange error: {e}")
        raise HTTPException(status_code=500, detail="Session exchange failed")

@auth_router.get("/me")
async def get_me(user: dict = Depends(get_current_user)):
    """Get current user profile"""
    return {k: v for k, v in user.items() if k != "password_hash"}

@auth_router.post("/logout")
async def logout(authorization: Optional[str] = Header(None)):
    """Logout and invalidate session"""
    if authorization:
        token = authorization.replace("Bearer ", "") if authorization.startswith("Bearer ") else authorization
        await db.user_sessions.delete_one({"session_token": token})
    return {"message": "Logged out successfully"}

# ==================== USER ROUTES ====================

@user_router.put("/profile")
async def update_profile(update_data: UserUpdate, user: dict = Depends(get_current_user)):
    """Update user profile"""
    update_dict = {k: v for k, v in update_data.dict().items() if v is not None}
    
    if update_dict:
        await db.users.update_one(
            {"user_id": user["user_id"]},
            {"$set": update_dict}
        )
    
    updated_user = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0, "password_hash": 0})
    return updated_user

@user_router.get("/profile")
async def get_profile(user: dict = Depends(get_current_user)):
    """Get user profile"""
    return {k: v for k, v in user.items() if k != "password_hash"}

# ==================== FOOD ROUTES ====================

@food_router.post("/analyze")
async def analyze_food(request: FoodAnalyzeRequest, user: dict = Depends(get_current_user)):
    """Analyze food from text, barcode, or image"""
    
    result = None
    usda_data = None
    
    # Search USDA first for text or barcode
    if request.barcode:
        usda_data = await search_usda_barcode(request.barcode)
    elif request.text:
        usda_data = await search_usda_food(request.text)
    
    # Use AI for comprehensive analysis
    food_description = request.text or (usda_data.get("description") if usda_data else "Unknown food")
    ai_analysis = await analyze_food_with_ai(food_description, request.image_base64)
    
    # Merge USDA data if available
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
    
    # Check for user allergens
    user_allergens = user.get("allergies", [])
    detected_allergens = ai_analysis.get("allergens", [])
    allergen_warnings = [a for a in detected_allergens if any(ua.lower() in a.lower() for ua in user_allergens)]
    ai_analysis["allergen_warnings"] = allergen_warnings
    
    return ai_analysis

@food_router.post("/log")
async def log_food(food_log: FoodLogCreate, user: dict = Depends(get_current_user)):
    """Log a food item"""
    log_entry = FoodLog(
        user_id=user["user_id"],
        **food_log.dict()
    )
    
    await db.food_logs.insert_one(log_entry.dict())
    return log_entry

@food_router.get("/logs")
async def get_food_logs(
    date: Optional[str] = None,
    limit: int = 50,
    user: dict = Depends(get_current_user)
):
    """Get food logs for user"""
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
    """Delete a food log"""
    result = await db.food_logs.delete_one({"id": log_id, "user_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Log not found")
    return {"message": "Log deleted"}

@food_router.get("/search")
async def search_food(query: str, user: dict = Depends(get_current_user)):
    """Search USDA database for foods"""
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
    """Log water intake"""
    log_entry = WaterLog(
        user_id=user["user_id"],
        amount_ml=water_log.amount_ml
    )
    
    await db.water_logs.insert_one(log_entry.dict())
    return log_entry

@water_router.get("/logs")
async def get_water_logs(
    date: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    """Get water logs for user"""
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
    """Get today's water intake summary"""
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
    """Delete a water log"""
    result = await db.water_logs.delete_one({"id": log_id, "user_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Log not found")
    return {"message": "Log deleted"}

# ==================== DASHBOARD ROUTES ====================

@dashboard_router.get("/today")
async def get_today_summary(user: dict = Depends(get_current_user)):
    """Get today's nutrition and hydration summary"""
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    tomorrow = today + timedelta(days=1)
    
    # Get food logs
    food_logs = await db.food_logs.find({
        "user_id": user["user_id"],
        "logged_at": {"$gte": today, "$lt": tomorrow}
    }, {"_id": 0}).to_list(100)
    
    # Get water logs
    water_logs = await db.water_logs.find({
        "user_id": user["user_id"],
        "logged_at": {"$gte": today, "$lt": tomorrow}
    }, {"_id": 0}).to_list(100)
    
    # Calculate totals
    total_calories = sum(log.get("calories", 0) * log.get("servings", 1) for log in food_logs)
    total_protein = sum(log.get("protein", 0) * log.get("servings", 1) for log in food_logs)
    total_carbs = sum(log.get("carbs", 0) * log.get("servings", 1) for log in food_logs)
    total_fat = sum(log.get("fat", 0) * log.get("servings", 1) for log in food_logs)
    total_water = sum(log.get("amount_ml", 0) for log in water_logs)
    
    calorie_goal = user.get("daily_calorie_goal", 2000)
    water_goal = user.get("daily_water_goal", 2500)
    
    # Group meals by type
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
        "meals": meals_by_type,
        "meals_logged": len(food_logs),
        "water_logs": len(water_logs)
    }

@dashboard_router.get("/weekly")
async def get_weekly_summary(user: dict = Depends(get_current_user)):
    """Get weekly nutrition summary"""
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
        
        daily_summaries.append({
            "date": day.strftime("%Y-%m-%d"),
            "day_name": day.strftime("%a"),
            "calories": sum(log.get("calories", 0) * log.get("servings", 1) for log in food_logs),
            "protein": sum(log.get("protein", 0) * log.get("servings", 1) for log in food_logs),
            "carbs": sum(log.get("carbs", 0) * log.get("servings", 1) for log in food_logs),
            "fat": sum(log.get("fat", 0) * log.get("servings", 1) for log in food_logs),
            "water_ml": sum(log.get("amount_ml", 0) for log in water_logs),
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
            "water_ml": round(sum(d["water_ml"] for d in daily_summaries) / 7, 1)
        }
    }

# ==================== MAIN APP SETUP ====================

@api_router.get("/")
async def root():
    return {"message": "NutriOS API v1.0", "status": "healthy"}

@api_router.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.now(timezone.utc).isoformat()}

# Include all routers
api_router.include_router(auth_router)
api_router.include_router(user_router)
api_router.include_router(food_router)
api_router.include_router(water_router)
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
