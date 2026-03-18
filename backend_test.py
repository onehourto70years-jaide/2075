#!/usr/bin/env python3
"""
NutriOS Backend API Testing Suite
Tests all backend API endpoints with realistic data
"""

import asyncio
import aiohttp
import json
import uuid
from datetime import datetime, timezone
import sys

# Base URL from environment
BASE_URL = "https://nutrios-preview.preview.emergentagent.com/api"

class NutriOSAPITester:
    def __init__(self):
        self.session = None
        self.auth_token = None
        self.user_data = None
        self.test_results = []
        
    async def __aenter__(self):
        self.session = aiohttp.ClientSession()
        return self
        
    async def __aexit__(self, exc_type, exc_val, exc_tb):
        if self.session:
            await self.session.close()
    
    def log_result(self, test_name: str, success: bool, details: str = "", response_data=None):
        """Log test result"""
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status} {test_name}")
        if details:
            print(f"   Details: {details}")
        if not success and response_data:
            print(f"   Response: {response_data}")
        print()
        
        self.test_results.append({
            "test": test_name,
            "success": success,
            "details": details,
            "response": response_data
        })
    
    async def test_register(self):
        """Test user registration"""
        test_name = "POST /api/auth/register"
        
        # Generate realistic test data
        test_email = f"sarah.johnson+{uuid.uuid4().hex[:8]}@example.com"
        payload = {
            "email": test_email,
            "password": "NutriOS2024!",
            "name": "Sarah Johnson"
        }
        
        try:
            async with self.session.post(f"{BASE_URL}/auth/register", json=payload) as response:
                if response.status == 200:
                    data = await response.json()
                    if "user_id" in data and "token" in data and "email" in data:
                        self.auth_token = data["token"]
                        self.user_data = data
                        self.log_result(test_name, True, f"Registered user: {data['name']}")
                        return True
                    else:
                        self.log_result(test_name, False, "Missing required fields in response", data)
                else:
                    error_data = await response.text()
                    self.log_result(test_name, False, f"HTTP {response.status}", error_data)
        except Exception as e:
            self.log_result(test_name, False, f"Exception: {str(e)}")
        
        return False
    
    async def test_login(self):
        """Test user login with existing credentials"""
        test_name = "POST /api/auth/login"
        
        if not self.user_data:
            self.log_result(test_name, False, "No registered user available for login test")
            return False
        
        payload = {
            "email": self.user_data["email"],
            "password": "NutriOS2024!"
        }
        
        try:
            async with self.session.post(f"{BASE_URL}/auth/login", json=payload) as response:
                if response.status == 200:
                    data = await response.json()
                    if "token" in data and "user_id" in data:
                        self.log_result(test_name, True, f"Login successful for: {data.get('name', data['user_id'])}")
                        return True
                    else:
                        self.log_result(test_name, False, "Missing token or user_id in response", data)
                else:
                    error_data = await response.text()
                    self.log_result(test_name, False, f"HTTP {response.status}", error_data)
        except Exception as e:
            self.log_result(test_name, False, f"Exception: {str(e)}")
        
        return False
    
    async def test_get_me(self):
        """Test get current user"""
        test_name = "GET /api/auth/me"
        
        if not self.auth_token:
            self.log_result(test_name, False, "No auth token available")
            return False
        
        headers = {"Authorization": f"Bearer {self.auth_token}"}
        
        try:
            async with self.session.get(f"{BASE_URL}/auth/me", headers=headers) as response:
                if response.status == 200:
                    data = await response.json()
                    if "user_id" in data and "email" in data:
                        self.log_result(test_name, True, f"Retrieved profile for: {data.get('name', data['user_id'])}")
                        return True
                    else:
                        self.log_result(test_name, False, "Missing user data in response", data)
                else:
                    error_data = await response.text()
                    self.log_result(test_name, False, f"HTTP {response.status}", error_data)
        except Exception as e:
            self.log_result(test_name, False, f"Exception: {str(e)}")
        
        return False
    
    async def test_update_profile(self):
        """Test user profile update"""
        test_name = "PUT /api/users/profile"
        
        if not self.auth_token:
            self.log_result(test_name, False, "No auth token available")
            return False
        
        payload = {
            "age": 28,
            "weight": 65.5,
            "height": 165.0,
            "goal": "weight_loss",
            "allergies": ["nuts", "shellfish"],
            "diet_preferences": ["vegetarian", "low-carb"],
            "daily_calorie_goal": 1800,
            "daily_water_goal": 2800
        }
        
        headers = {"Authorization": f"Bearer {self.auth_token}"}
        
        try:
            async with self.session.put(f"{BASE_URL}/users/profile", json=payload, headers=headers) as response:
                if response.status == 200:
                    data = await response.json()
                    if "user_id" in data and data.get("age") == 28 and "nuts" in data.get("allergies", []):
                        self.log_result(test_name, True, "Profile updated with age, weight, allergies, and preferences")
                        return True
                    else:
                        self.log_result(test_name, False, "Profile not updated correctly", data)
                else:
                    error_data = await response.text()
                    self.log_result(test_name, False, f"HTTP {response.status}", error_data)
        except Exception as e:
            self.log_result(test_name, False, f"Exception: {str(e)}")
        
        return False
    
    async def test_food_analyze(self):
        """Test food analysis with AI"""
        test_name = "POST /api/food/analyze"
        
        if not self.auth_token:
            self.log_result(test_name, False, "No auth token available")
            return False
        
        payload = {"text": "chicken rice"}
        headers = {"Authorization": f"Bearer {self.auth_token}"}
        
        try:
            async with self.session.post(f"{BASE_URL}/food/analyze", json=payload, headers=headers) as response:
                if response.status == 200:
                    data = await response.json()
                    if "food_name" in data and "calories" in data and "macronutrients" in data:
                        self.log_result(test_name, True, f"AI analyzed '{data['food_name']}' - {data['calories']} calories")
                        return True
                    else:
                        self.log_result(test_name, False, "Missing required analysis fields", data)
                else:
                    error_data = await response.text()
                    self.log_result(test_name, False, f"HTTP {response.status}", error_data)
        except Exception as e:
            self.log_result(test_name, False, f"Exception: {str(e)}")
        
        return False
    
    async def test_food_search(self):
        """Test USDA food search"""
        test_name = "GET /api/food/search"
        
        if not self.auth_token:
            self.log_result(test_name, False, "No auth token available")
            return False
        
        headers = {"Authorization": f"Bearer {self.auth_token}"}
        
        try:
            async with self.session.get(f"{BASE_URL}/food/search?query=chicken", headers=headers) as response:
                if response.status == 200:
                    data = await response.json()
                    if isinstance(data, list) and len(data) > 0:
                        first_item = data[0]
                        if "name" in first_item and "calories" in first_item:
                            self.log_result(test_name, True, f"Found {len(data)} foods, first: {first_item['name']}")
                            return True
                    self.log_result(test_name, False, "No valid food results returned", data)
                else:
                    error_data = await response.text()
                    self.log_result(test_name, False, f"HTTP {response.status}", error_data)
        except Exception as e:
            self.log_result(test_name, False, f"Exception: {str(e)}")
        
        return False
    
    async def test_food_log(self):
        """Test food logging"""
        test_name = "POST /api/food/log"
        
        if not self.auth_token:
            self.log_result(test_name, False, "No auth token available")
            return False
        
        payload = {
            "food_name": "Grilled Chicken Breast",
            "serving_size": "150g",
            "servings": 1.0,
            "calories": 231,
            "protein": 43.5,
            "carbs": 0,
            "fat": 5.0,
            "fiber": 0,
            "sugar": 0,
            "meal_type": "dinner"
        }
        
        headers = {"Authorization": f"Bearer {self.auth_token}"}
        
        try:
            async with self.session.post(f"{BASE_URL}/food/log", json=payload, headers=headers) as response:
                if response.status == 200:
                    data = await response.json()
                    if "id" in data and "user_id" in data and data.get("food_name") == payload["food_name"]:
                        self.log_result(test_name, True, f"Logged '{data['food_name']}' - {data['calories']} calories")
                        return True
                    else:
                        self.log_result(test_name, False, "Food log not created correctly", data)
                else:
                    error_data = await response.text()
                    self.log_result(test_name, False, f"HTTP {response.status}", error_data)
        except Exception as e:
            self.log_result(test_name, False, f"Exception: {str(e)}")
        
        return False
    
    async def test_get_food_logs(self):
        """Test getting food logs"""
        test_name = "GET /api/food/logs"
        
        if not self.auth_token:
            self.log_result(test_name, False, "No auth token available")
            return False
        
        headers = {"Authorization": f"Bearer {self.auth_token}"}
        
        try:
            async with self.session.get(f"{BASE_URL}/food/logs", headers=headers) as response:
                if response.status == 200:
                    data = await response.json()
                    if isinstance(data, list):
                        self.log_result(test_name, True, f"Retrieved {len(data)} food logs")
                        return True
                    else:
                        self.log_result(test_name, False, "Invalid food logs response format", data)
                else:
                    error_data = await response.text()
                    self.log_result(test_name, False, f"HTTP {response.status}", error_data)
        except Exception as e:
            self.log_result(test_name, False, f"Exception: {str(e)}")
        
        return False
    
    async def test_water_log(self):
        """Test water logging"""
        test_name = "POST /api/water/log"
        
        if not self.auth_token:
            self.log_result(test_name, False, "No auth token available")
            return False
        
        payload = {"amount_ml": 500}
        headers = {"Authorization": f"Bearer {self.auth_token}"}
        
        try:
            async with self.session.post(f"{BASE_URL}/water/log", json=payload, headers=headers) as response:
                if response.status == 200:
                    data = await response.json()
                    if "id" in data and "user_id" in data and data.get("amount_ml") == 500:
                        self.log_result(test_name, True, f"Logged {data['amount_ml']}ml of water")
                        return True
                    else:
                        self.log_result(test_name, False, "Water log not created correctly", data)
                else:
                    error_data = await response.text()
                    self.log_result(test_name, False, f"HTTP {response.status}", error_data)
        except Exception as e:
            self.log_result(test_name, False, f"Exception: {str(e)}")
        
        return False
    
    async def test_water_today(self):
        """Test getting today's water summary"""
        test_name = "GET /api/water/today"
        
        if not self.auth_token:
            self.log_result(test_name, False, "No auth token available")
            return False
        
        headers = {"Authorization": f"Bearer {self.auth_token}"}
        
        try:
            async with self.session.get(f"{BASE_URL}/water/today", headers=headers) as response:
                if response.status == 200:
                    data = await response.json()
                    if "total_ml" in data and "goal_ml" in data and "progress_percent" in data:
                        self.log_result(test_name, True, f"Water summary: {data['total_ml']}ml/{data['goal_ml']}ml ({data['progress_percent']}%)")
                        return True
                    else:
                        self.log_result(test_name, False, "Missing water summary fields", data)
                else:
                    error_data = await response.text()
                    self.log_result(test_name, False, f"HTTP {response.status}", error_data)
        except Exception as e:
            self.log_result(test_name, False, f"Exception: {str(e)}")
        
        return False
    
    async def test_dashboard_today(self):
        """Test today's dashboard"""
        test_name = "GET /api/dashboard/today"
        
        if not self.auth_token:
            self.log_result(test_name, False, "No auth token available")
            return False
        
        headers = {"Authorization": f"Bearer {self.auth_token}"}
        
        try:
            async with self.session.get(f"{BASE_URL}/dashboard/today", headers=headers) as response:
                if response.status == 200:
                    data = await response.json()
                    required_fields = ["date", "nutrition", "hydration", "meals"]
                    if all(field in data for field in required_fields):
                        calories = data["nutrition"]["calories"]["current"]
                        water = data["hydration"]["current"]
                        meals = data["meals_logged"]
                        self.log_result(test_name, True, f"Dashboard: {calories} cal, {water}ml water, {meals} meals")
                        return True
                    else:
                        self.log_result(test_name, False, "Missing dashboard fields", data)
                else:
                    error_data = await response.text()
                    self.log_result(test_name, False, f"HTTP {response.status}", error_data)
        except Exception as e:
            self.log_result(test_name, False, f"Exception: {str(e)}")
        
        return False
    
    async def test_dashboard_weekly(self):
        """Test weekly dashboard"""
        test_name = "GET /api/dashboard/weekly"
        
        if not self.auth_token:
            self.log_result(test_name, False, "No auth token available")
            return False
        
        headers = {"Authorization": f"Bearer {self.auth_token}"}
        
        try:
            async with self.session.get(f"{BASE_URL}/dashboard/weekly", headers=headers) as response:
                if response.status == 200:
                    data = await response.json()
                    if "daily_data" in data and "averages" in data and "period" in data:
                        daily_count = len(data["daily_data"])
                        avg_calories = data["averages"]["calories"]
                        self.log_result(test_name, True, f"Weekly data: {daily_count} days, avg {avg_calories} cal/day")
                        return True
                    else:
                        self.log_result(test_name, False, "Missing weekly dashboard fields", data)
                else:
                    error_data = await response.text()
                    self.log_result(test_name, False, f"HTTP {response.status}", error_data)
        except Exception as e:
            self.log_result(test_name, False, f"Exception: {str(e)}")
        
        return False
    
    async def run_all_tests(self):
        """Run all API tests in sequence"""
        print("🧪 NutriOS Backend API Testing Suite")
        print("="*50)
        print(f"Base URL: {BASE_URL}")
        print()
        
        # Test sequence - authentication first, then other features
        tests = [
            ("Authentication", [
                self.test_register,
                self.test_login,
                self.test_get_me,
            ]),
            ("User Profile", [
                self.test_update_profile,
            ]),
            ("Food Analysis & Tracking", [
                self.test_food_analyze,
                self.test_food_search,
                self.test_food_log,
                self.test_get_food_logs,
            ]),
            ("Water Tracking", [
                self.test_water_log,
                self.test_water_today,
            ]),
            ("Dashboard & Analytics", [
                self.test_dashboard_today,
                self.test_dashboard_weekly,
            ])
        ]
        
        for category, test_methods in tests:
            print(f"📋 {category}")
            print("-" * 30)
            for test_method in test_methods:
                await test_method()
            print()
        
        # Summary
        total_tests = len(self.test_results)
        passed_tests = sum(1 for result in self.test_results if result["success"])
        failed_tests = total_tests - passed_tests
        
        print("📊 TEST SUMMARY")
        print("="*50)
        print(f"Total Tests: {total_tests}")
        print(f"✅ Passed: {passed_tests}")
        print(f"❌ Failed: {failed_tests}")
        print(f"Success Rate: {(passed_tests/total_tests*100):.1f}%")
        
        if failed_tests > 0:
            print("\n🚨 FAILED TESTS:")
            for result in self.test_results:
                if not result["success"]:
                    print(f"  - {result['test']}: {result['details']}")
        
        print()
        return passed_tests == total_tests

async def main():
    """Main test runner"""
    try:
        async with NutriOSAPITester() as tester:
            success = await tester.run_all_tests()
            return 0 if success else 1
    except Exception as e:
        print(f"❌ Test runner failed: {str(e)}")
        return 1

if __name__ == "__main__":
    exit_code = asyncio.run(main())
    sys.exit(exit_code)