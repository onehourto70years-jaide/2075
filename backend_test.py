#!/usr/bin/env python3

import requests
import json
import sys
from datetime import datetime

# Test configuration
BASE_URL = "https://nutrios-preview.preview.emergentagent.com/api"
TEST_EMAIL = "test@nutrios.com"
TEST_PASSWORD = "test123"

class NutriOSAPITester:
    def __init__(self):
        self.token = None
        self.user_data = None
        self.test_results = []
        
    def log_test(self, test_name, success, details="", response_data=None):
        """Log test results"""
        status = "✅ PASS" if success else "❌ FAIL"
        self.test_results.append({
            "test": test_name,
            "status": status,
            "details": details,
            "response_data": response_data
        })
        print(f"{status}: {test_name}")
        if details:
            print(f"   {details}")
        if not success and response_data:
            print(f"   Response: {response_data}")
        print()

    def login(self):
        """Login and get authentication token"""
        try:
            response = requests.post(f"{BASE_URL}/auth/login", json={
                "email": TEST_EMAIL,
                "password": TEST_PASSWORD
            })
            
            if response.status_code == 200:
                data = response.json()
                self.token = data.get("token")
                self.user_data = data.get("user")
                self.log_test("Authentication", True, f"Successfully logged in as {TEST_EMAIL}")
                return True
            else:
                self.log_test("Authentication", False, f"Login failed with status {response.status_code}", response.json())
                return False
                
        except Exception as e:
            self.log_test("Authentication", False, f"Login error: {str(e)}")
            return False

    def get_headers(self):
        """Get headers with authentication token"""
        return {
            "Authorization": f"Bearer {self.token}",
            "Content-Type": "application/json"
        }

    def test_fitness_endpoints(self):
        """Test all fitness tracking endpoints"""
        print("\n=== TESTING FITNESS ENDPOINTS ===\n")
        
        # 1. Test GET /api/fitness/exercises
        try:
            response = requests.get(f"{BASE_URL}/fitness/exercises", headers=self.get_headers())
            if response.status_code == 200:
                exercises = response.json()
                if isinstance(exercises, list) and len(exercises) > 0:
                    self.log_test("GET /fitness/exercises", True, f"Retrieved {len(exercises)} exercises")
                else:
                    self.log_test("GET /fitness/exercises", False, "No exercises returned")
            else:
                self.log_test("GET /fitness/exercises", False, f"Status: {response.status_code}", response.text)
        except Exception as e:
            self.log_test("GET /fitness/exercises", False, str(e))

        # 2. Test POST /api/fitness/workouts - Log a workout
        workout_data = {
            "workout_name": "Morning Strength Training",
            "exercises": [
                {
                    "exercise_name": "Push-ups",
                    "sets": 3,
                    "reps": 15,
                    "calories_burned": 45
                },
                {
                    "exercise_name": "Squats", 
                    "sets": 3,
                    "reps": 20,
                    "calories_burned": 60
                }
            ],
            "total_duration_minutes": 45,
            "total_calories_burned": 105,
            "notes": "Good morning workout session"
        }
        
        try:
            response = requests.post(f"{BASE_URL}/fitness/workouts", 
                                   headers=self.get_headers(), 
                                   json=workout_data)
            if response.status_code == 200:
                workout = response.json()
                self.workout_id = workout.get("id")
                self.log_test("POST /fitness/workouts", True, f"Logged workout: {workout['workout_name']}")
            else:
                self.log_test("POST /fitness/workouts", False, f"Status: {response.status_code}", response.text)
        except Exception as e:
            self.log_test("POST /fitness/workouts", False, str(e))

        # 3. Test GET /api/fitness/workouts - Get workout history
        try:
            response = requests.get(f"{BASE_URL}/fitness/workouts", headers=self.get_headers())
            if response.status_code == 200:
                workouts = response.json()
                self.log_test("GET /fitness/workouts", True, f"Retrieved {len(workouts)} workout(s)")
            else:
                self.log_test("GET /fitness/workouts", False, f"Status: {response.status_code}", response.text)
        except Exception as e:
            self.log_test("GET /fitness/workouts", False, str(e))

        # 4. Test POST /api/fitness/steps - Log steps
        steps_data = {
            "steps": 8500,
            "distance_km": 6.8,
            "calories_burned": 340
        }
        
        try:
            response = requests.post(f"{BASE_URL}/fitness/steps", 
                                   headers=self.get_headers(), 
                                   json=steps_data)
            if response.status_code == 200:
                steps = response.json()
                self.log_test("POST /fitness/steps", True, f"Logged {steps['steps']} steps")
            else:
                self.log_test("POST /fitness/steps", False, f"Status: {response.status_code}", response.text)
        except Exception as e:
            self.log_test("POST /fitness/steps", False, str(e))

        # 5. Test GET /api/fitness/steps/today
        try:
            response = requests.get(f"{BASE_URL}/fitness/steps/today", headers=self.get_headers())
            if response.status_code == 200:
                steps = response.json()
                self.log_test("GET /fitness/steps/today", True, f"Today's steps: {steps['steps']}/{steps['goal']}")
            else:
                self.log_test("GET /fitness/steps/today", False, f"Status: {response.status_code}", response.text)
        except Exception as e:
            self.log_test("GET /fitness/steps/today", False, str(e))

        # 6. Test GET /api/fitness/summary/today
        try:
            response = requests.get(f"{BASE_URL}/fitness/summary/today", headers=self.get_headers())
            if response.status_code == 200:
                summary = response.json()
                self.log_test("GET /fitness/summary/today", True, 
                            f"Fitness summary: {summary['workout_count']} workouts, {summary['steps']} steps")
            else:
                self.log_test("GET /fitness/summary/today", False, f"Status: {response.status_code}", response.text)
        except Exception as e:
            self.log_test("GET /fitness/summary/today", False, str(e))

    def test_meal_planner_endpoints(self):
        """Test meal planner endpoints"""
        print("\n=== TESTING MEAL PLANNER ENDPOINTS ===\n")
        
        # 7. Test POST /api/meal-planner/generate - Generate AI meal plan
        meal_plan_request = {
            "goal": "weight_loss",
            "diet_type": "Mediterranean",
            "calorie_target": 1800,
            "exclude_ingredients": ["nuts", "shellfish"]
        }
        
        try:
            response = requests.post(f"{BASE_URL}/meal-planner/generate", 
                                   headers=self.get_headers(), 
                                   json=meal_plan_request)
            if response.status_code == 200:
                meal_plan = response.json()
                self.meal_plan_id = meal_plan.get("id")
                self.log_test("POST /meal-planner/generate", True, 
                            f"Generated meal plan: {meal_plan['name']} with {len(meal_plan['days'])} days")
            else:
                self.log_test("POST /meal-planner/generate", False, f"Status: {response.status_code}", response.text)
        except Exception as e:
            self.log_test("POST /meal-planner/generate", False, str(e))

        # 8. Test GET /api/meal-planner/plans - Get meal plans
        try:
            response = requests.get(f"{BASE_URL}/meal-planner/plans", headers=self.get_headers())
            if response.status_code == 200:
                plans = response.json()
                self.log_test("GET /meal-planner/plans", True, f"Retrieved {len(plans)} meal plan(s)")
            else:
                self.log_test("GET /meal-planner/plans", False, f"Status: {response.status_code}", response.text)
        except Exception as e:
            self.log_test("GET /meal-planner/plans", False, str(e))

    def test_routine_endpoints(self):
        """Test routine endpoints"""
        print("\n=== TESTING ROUTINE ENDPOINTS ===\n")
        
        # 9. Test GET /api/routine/templates - Get routine templates
        try:
            response = requests.get(f"{BASE_URL}/routine/templates", headers=self.get_headers())
            if response.status_code == 200:
                templates = response.json()
                self.log_test("GET /routine/templates", True, f"Retrieved {len(templates)} routine template(s)")
            else:
                self.log_test("GET /routine/templates", False, f"Status: {response.status_code}", response.text)
        except Exception as e:
            self.log_test("GET /routine/templates", False, str(e))

        # 10. Test POST /api/routine/ - Create routine
        routine_data = {
            "name": "My Daily Productivity Routine",
            "day_of_week": None,  # Daily routine
            "activities": [
                {
                    "name": "Morning Meditation",
                    "category": "health",
                    "start_time": "06:00",
                    "end_time": "06:20",
                    "priority": "high",
                    "notes": "10-minute mindfulness session"
                },
                {
                    "name": "Exercise",
                    "category": "fitness", 
                    "start_time": "06:30",
                    "end_time": "07:15",
                    "priority": "high",
                    "notes": "45-minute workout"
                },
                {
                    "name": "Focused Work Block",
                    "category": "work",
                    "start_time": "09:00", 
                    "end_time": "11:00",
                    "priority": "high",
                    "notes": "Deep work session"
                }
            ]
        }
        
        try:
            response = requests.post(f"{BASE_URL}/routine/", 
                                   headers=self.get_headers(), 
                                   json=routine_data)
            if response.status_code == 200:
                routine = response.json()
                self.routine_id = routine.get("id")
                self.log_test("POST /routine/", True, f"Created routine: {routine['name']}")
            else:
                self.log_test("POST /routine/", False, f"Status: {response.status_code}", response.text)
        except Exception as e:
            self.log_test("POST /routine/", False, str(e))

        # 11. Test GET /api/routine/ - Get routines
        try:
            response = requests.get(f"{BASE_URL}/routine/", headers=self.get_headers())
            if response.status_code == 200:
                routines = response.json()
                self.log_test("GET /routine/", True, f"Retrieved {len(routines)} routine(s)")
            else:
                self.log_test("GET /routine/", False, f"Status: {response.status_code}", response.text)
        except Exception as e:
            self.log_test("GET /routine/", False, str(e))

        # 12. Test POST /api/routine/{id}/complete-activity - Mark activity complete
        if hasattr(self, 'routine_id') and self.routine_id:
            # First get the routine to get the actual activity ID
            try:
                routine_response = requests.get(f"{BASE_URL}/routine/{self.routine_id}", headers=self.get_headers())
                if routine_response.status_code == 200:
                    routine = routine_response.json()
                    if routine.get("activities"):
                        activity_id = routine["activities"][0]["id"]
                        activity_update = {
                            "activity_id": activity_id,
                            "is_completed": True
                        }
                        
                        response = requests.post(f"{BASE_URL}/routine/{self.routine_id}/complete-activity", 
                                               headers=self.get_headers(), 
                                               json=activity_update)
                        if response.status_code == 200:
                            result = response.json()
                            self.log_test("POST /routine/{id}/complete-activity", True, 
                                        f"Marked activity complete. Adherence: {result.get('adherence_percent', 0)}%")
                        else:
                            self.log_test("POST /routine/{id}/complete-activity", False, 
                                        f"Status: {response.status_code}", response.text)
                    else:
                        self.log_test("POST /routine/{id}/complete-activity", False, "No activities found in routine")
                else:
                    self.log_test("POST /routine/{id}/complete-activity", False, 
                                f"Failed to get routine: {routine_response.status_code}")
            except Exception as e:
                self.log_test("POST /routine/{id}/complete-activity", False, str(e))

    def test_analytics_endpoints(self):
        """Test analytics endpoints"""
        print("\n=== TESTING ANALYTICS ENDPOINTS ===\n")
        
        # 13. Test GET /api/dashboard/monthly - Get monthly analytics
        try:
            response = requests.get(f"{BASE_URL}/dashboard/monthly", headers=self.get_headers())
            if response.status_code == 200:
                analytics = response.json()
                totals = analytics.get("totals", {})
                self.log_test("GET /dashboard/monthly", True, 
                            f"Monthly analytics: {totals.get('calories_consumed', 0)} calories, " +
                            f"{totals.get('total_workouts', 0)} workouts")
            else:
                self.log_test("GET /dashboard/monthly", False, f"Status: {response.status_code}", response.text)
        except Exception as e:
            self.log_test("GET /dashboard/monthly", False, str(e))

    def test_notification_endpoints(self):
        """Test notification endpoints"""
        print("\n=== TESTING NOTIFICATION ENDPOINTS ===\n")
        
        # 14. Test GET /api/notifications/settings - Get notification settings
        try:
            response = requests.get(f"{BASE_URL}/notifications/settings", headers=self.get_headers())
            if response.status_code == 200:
                settings = response.json()
                self.log_test("GET /notifications/settings", True, 
                            f"Notification settings retrieved. Water reminders: {settings.get('water_reminders')}")
            else:
                self.log_test("GET /notifications/settings", False, f"Status: {response.status_code}", response.text)
        except Exception as e:
            self.log_test("GET /notifications/settings", False, str(e))

        # 15. Test PUT /api/notifications/settings - Update notification settings
        settings_update = {
            "water_reminders": True,
            "water_reminder_interval_hours": 3,
            "meal_reminders": True,
            "workout_reminders": False,
            "routine_reminders": True,
            "morning_summary": True,
            "evening_summary": False
        }
        
        try:
            response = requests.put(f"{BASE_URL}/notifications/settings", 
                                  headers=self.get_headers(), 
                                  json=settings_update)
            if response.status_code == 200:
                updated_settings = response.json()
                self.log_test("PUT /notifications/settings", True, 
                            f"Updated settings. Water interval: {updated_settings.get('water_reminder_interval_hours')}h")
            else:
                self.log_test("PUT /notifications/settings", False, f"Status: {response.status_code}", response.text)
        except Exception as e:
            self.log_test("PUT /notifications/settings", False, str(e))

        # 16. Test GET /api/notifications/scheduled - Get scheduled notifications  
        try:
            response = requests.get(f"{BASE_URL}/notifications/scheduled", headers=self.get_headers())
            if response.status_code == 200:
                scheduled = response.json()
                self.log_test("GET /notifications/scheduled", True, 
                            f"Retrieved {len(scheduled)} scheduled notification(s)")
            else:
                self.log_test("GET /notifications/scheduled", False, f"Status: {response.status_code}", response.text)
        except Exception as e:
            self.log_test("GET /notifications/scheduled", False, str(e))

    def run_all_tests(self):
        """Run all API tests"""
        print("=" * 80)
        print(f"🧪 NUTRIOS ENHANCED API TESTING - {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
        print(f"🌐 Base URL: {BASE_URL}")
        print(f"👤 Test User: {TEST_EMAIL}")
        print("=" * 80)
        
        # Login first
        if not self.login():
            print("❌ Authentication failed - Cannot proceed with tests")
            return False
        
        # Run all test suites
        self.test_fitness_endpoints()
        self.test_meal_planner_endpoints()  
        self.test_routine_endpoints()
        self.test_analytics_endpoints()
        self.test_notification_endpoints()
        
        # Print final summary
        self.print_summary()
        return True

    def print_summary(self):
        """Print test results summary"""
        print("\n" + "=" * 80)
        print("📊 TEST RESULTS SUMMARY")
        print("=" * 80)
        
        passed = len([r for r in self.test_results if r["status"] == "✅ PASS"])
        failed = len([r for r in self.test_results if r["status"] == "❌ FAIL"])
        total = len(self.test_results)
        
        print(f"✅ PASSED: {passed}/{total}")
        print(f"❌ FAILED: {failed}/{total}")
        print(f"📈 SUCCESS RATE: {(passed/total)*100:.1f}%")
        
        if failed > 0:
            print(f"\n❌ FAILED TESTS:")
            for result in self.test_results:
                if result["status"] == "❌ FAIL":
                    print(f"   • {result['test']}: {result['details']}")
        
        print("\n" + "=" * 80)

if __name__ == "__main__":
    tester = NutriOSAPITester()
    success = tester.run_all_tests()
    sys.exit(0 if success else 1)