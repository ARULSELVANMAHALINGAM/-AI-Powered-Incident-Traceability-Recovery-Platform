import boto3
import os
from dotenv import load_dotenv
from pathlib import Path

env_path = Path(__file__).resolve().parent.parent / '.env'
load_dotenv(dotenv_path=env_path)

dynamodb = boto3.client('dynamodb',
                        aws_access_key_id=os.getenv('AWS_ACCESS_KEY_ID'),
                        aws_secret_access_key=os.getenv('AWS_SECRET_ACCESS_KEY'),
                        region_name=os.getenv('AWS_DEFAULT_REGION', 'us-east-1'))

def create_table(table_name, key_name):
    try:
        print(f"Attempting to create DynamoDB table '{table_name}'...")
        dynamodb.create_table(
            TableName=table_name,
            KeySchema=[
                {
                    'AttributeName': key_name,
                    'KeyType': 'HASH'  # Partition key
                }
            ],
            AttributeDefinitions=[
                {
                    'AttributeName': key_name,
                    'AttributeType': 'S'
                }
            ],
            BillingMode='PAY_PER_REQUEST'
        )
        print(f"Table '{table_name}' creation initiated successfully!")
    except dynamodb.exceptions.ResourceInUseException:
        print(f"Table '{table_name}' already exists. We are good to go!")
    except Exception as e:
        print(f"Error creating table {table_name}: {e}")

create_table('IncidentHistory', 'incident_id')
create_table('IncidentTrainingData', 'training_id')
