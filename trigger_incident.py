import requests
import time
import random

# Configuration
BACKEND_URL = "http://localhost:8000"

SCENARIOS = [
    {
        "name": "Payment Service Primary Failure (ECOM-105)",
        "log": """ERROR TypeError: Cannot read property 'wallet' of null
at payment/process.js:24
service: payment-service
timestamp: {timestamp}""",
        "description": "Triggered when a user tries to checkout with a null wallet session."
    },
    {
        "name": "Auth Service Critical Crash (ECOM-103)",
        "log": """ERROR TypeError: Cannot read property 'user' of undefined
at auth/login.js:42
service: auth-service
timestamp: {timestamp}""",
        "description": "Triggered when the login handler fails to resolve a user object."
    },
    {
        "name": "Cart Management Error (ECOM-107)",
        "log": """ERROR TypeError: Cannot read property 'cart' of undefined
at cart/add.js:18
service: cart-service
timestamp: {timestamp}""",
        "description": "Triggered when adding items to a non-existent shopping cart."
    },
    {
        "name": "Inventory Sync Alert (ECOM-108)",
        "log": """ERROR ReferenceError: productId is not defined
at inventory/sync.js:20
service: inventory-service
timestamp: {timestamp}""",
        "description": "Critical failure in cross-warehouse stock synchronization."
    }
]

def trigger_incident():
    print("🚀 Incident Trigger Tool for Enterprise RCA Dashboard")
    print("--------------------------------------------------")
    print("Available Scenarios:")
    for i, s in enumerate(SCENARIOS):
        print(f"{i+1}. {s['name']}")
    
    try:
        choice = int(input("\nSelect a scenario to trigger (1-4): ")) - 1
        if choice < 0 or choice >= len(SCENARIOS):
            print("❌ Invalid choice.")
            return
        
        selected = SCENARIOS[choice]
        current_ts = time.strftime("%Y-%m-%dT%H:%M:%S")
        final_log = selected['log'].format(timestamp=current_ts)
        
        print(f"\n📡 Sending incident to dashboard...")
        response = requests.post(f"{BACKEND_URL}/parse-log", json={"log_text": final_log})
        
        if response.status_code == 200:
            print("✅ SUCCESS: Incident pushed to live monitoring.")
            print("👉 Check your dashboard! (Live Mode should pick it up automatically)")
        else:
            print(f"❌ FAILED: Backend returned status code {response.status_code}")
            print(response.text)
            
    except ValueError:
        print("❌ Please enter a valid number.")
    except Exception as e:
        print(f"❌ Error connecting to backend: {e}")

if __name__ == "__main__":
    trigger_incident()
