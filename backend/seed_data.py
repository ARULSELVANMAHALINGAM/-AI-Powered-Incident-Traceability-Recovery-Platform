import boto3
import os
import uuid
from datetime import datetime, timedelta
from dotenv import load_dotenv
from pathlib import Path

env_path = Path(__file__).resolve().parent.parent / '.env'
load_dotenv(dotenv_path=env_path)

dynamodb = boto3.resource('dynamodb',
                        aws_access_key_id=os.getenv('AWS_ACCESS_KEY_ID'),
                        aws_secret_access_key=os.getenv('AWS_SECRET_ACCESS_KEY'),
                        region_name=os.getenv('AWS_DEFAULT_REGION', 'us-east-1'))

incident_table = dynamodb.Table('IncidentHistory')

synthetic_data = [
    {
        "error_type": "NetworkConfigError",
        "file": "config/bgp_routes.yml",
        "service": "dns-routing-layer",
        "raw_text": "FATAL [dns-routing-layer] BGP Routes Withdrawn: DNS Unreachable at config/bgp_routes.yml:14. Global resolution failure.",
        "blamed_commit_sha": "fb2021a",
        "blamed_commit_msg": "Update backbone capacity - modify AS BGP routing tables",
        "days_ago": 900
    },
    {
        "error_type": "BufferOverflow",
        "file": "edge/cache_parser.c",
        "service": "cdn-edge-servers",
        "raw_text": "CRITICAL [cdn-edge-servers] BufferOverflow: edge/cache_parser.c:88 - Uncaught edge configuration crash causing global 503s.",
        "blamed_commit_sha": "fstly21",
        "blamed_commit_msg": "Refactor edge caching parser logic for new customer config format",
        "days_ago": 1050
    },
    {
        "error_type": "BootLoopException",
        "file": "kernel/sys_driver.sys",
        "service": "endpoint-security-agent",
        "raw_text": "ERROR [endpoint-security-agent] BootLoopException at kernel/sys_driver.sys. Malformed pointer in channel file 291.",
        "blamed_commit_sha": "crwd24x",
        "blamed_commit_msg": "Deploy rapid logic threat definition channel file 291 update",
        "days_ago": 2
    },
    {
        "error_type": "ModuleNotFoundError",
        "file": "package.json",
        "service": "ci-cd-pipeline",
        "raw_text": "BuildFailed [ci-cd-pipeline] ModuleNotFoundError: Cannot find module 'left-pad' resolving dependencies.",
        "blamed_commit_sha": "npm001x",
        "blamed_commit_msg": "Remove unmaintained left-pad dependency from global registry",
        "days_ago": 1500
    }
]

print("Injecting synthetic historical data into DynamoDB...")

for data in synthetic_data:
    item = {
        'incident_id': str(uuid.uuid4()),
        'error_type': data["error_type"],
        'file': data["file"],
        'service': data["service"],
        'timestamp': (datetime.utcnow() - timedelta(days=data["days_ago"])).isoformat() + "Z",
        'raw_text': data["raw_text"],
        'blamed_commit_sha': data["blamed_commit_sha"],
        'blamed_commit_msg': data["blamed_commit_msg"],
        'similarity_features': {}
    }
    
    incident_table.put_item(Item=item)

print(f"Successfully seeded {len(synthetic_data)} synthetic incidents into the History Knowledge Base!")
