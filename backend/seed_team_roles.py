import boto3
import os
from dotenv import load_dotenv

# Load credentials
load_dotenv()

def update_team_data():
    dynamodb = boto3.resource('dynamodb',
                            aws_access_key_id=os.getenv('AWS_ACCESS_KEY_ID'),
                            aws_secret_access_key=os.getenv('AWS_SECRET_ACCESS_KEY'),
                            region_name=os.getenv('AWS_DEFAULT_REGION', 'us-east-1'))

    table_name = 'TeamDirectory'
    table = dynamodb.Table(table_name)

    # 3 Distinct Roles all pointing to the User for the demo
    # The role 'PAYMENT_SERVICE_LEAD' is the most appropriate for your current work
    team_members = [
        {
            'role': 'PAYMENT_SERVICE_LEAD',
            'user_name': 'Your Name',
            'email': 'your_email@example.com', # Updated to your personal email
            'squad': 'FinTech-Core',
            'notification_channel': 'High-Priority Email',
            'priority': 'P0 - Immediate Action Required'
        },
        {
            'role': 'QA_ENGINEER',
            'user_name': 'Your Name (QA Mode)',
            'email': 'your_email@example.com',
            'squad': 'Quality-Assurance',
            'notification_channel': 'Email',
            'priority': 'P2 - Verification'
        },
        {
            'role': 'ON_CALL_SRE',
            'user_name': 'Your Name (SRE Mode)',
            'email': 'your_email@example.com',
            'squad': 'Global-Reliability',
            'notification_channel': 'PagerDuty + Email',
            'priority': 'P0 - Emergency'
        }
    ]

    print(f"Updating TeamDirectory with your email: your_email@example.com...")
    with table.batch_writer() as batch:
        for member in team_members:
            batch.put_item(Item=member)
    
    print("✅ Successfully updated Industry Roles to point to your email.")

if __name__ == "__main__":
    update_team_data()
