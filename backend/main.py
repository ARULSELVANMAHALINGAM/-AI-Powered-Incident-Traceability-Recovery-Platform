import os
import re
from datetime import datetime
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
import requests
import google.generativeai as genai
import boto3

# Load from ../.env (since .env is in root)
from pathlib import Path
env_path = Path(__file__).resolve().parent.parent / '.env'
load_dotenv(dotenv_path=env_path)

app = FastAPI(title="Incident Analyzer API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Config
GITHUB_TOKEN = os.getenv("GITHUB_TOKEN")
GITHUB_REPO_OWNER = os.getenv("GITHUB_REPO_OWNER")
GITHUB_REPO_NAME = os.getenv("GITHUB_REPO_NAME")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)

class LogInput(BaseModel):
    log_text: str

class ParsedLog(BaseModel):
    error_type: str
    file: str
    line: int
    service: str
    timestamp: str

@app.post("/parse-log", response_model=ParsedLog)
async def parse_log(input: LogInput):
    log = input.log_text
    
    # 1. Regex to extract error type
    # e.g., "ERROR TypeError: Cannot read property" -> TypeError
    error_type_match = re.search(r'(?:ERROR\s+|Exception\s+|)([A-Za-z]+Error):', log)
    error_type = error_type_match.group(1) if error_type_match else "UnknownError"
    
    # 2. Regex to extract file name and line
    # e.g., "at auth/login.js:42" -> file: auth/login.js, line: 42
    file_match = re.search(r'at\s+([\w\/\.\-]+):(\d+)', log)
    file_name = file_match.group(1) if file_match else "UnknownFile"
    line_number = int(file_match.group(2)) if file_match else 0
    
    # 3. Extract service name
    # e.g., "service: checkout-api"
    service_match = re.search(r'service:\s*([a-zA-Z0-9\-]+)', log)
    service = service_match.group(1) if service_match else "UnknownService"
    
    # 4. Extract timestamp
    # e.g., "timestamp: 2026-03-07T10:32:11"
    timestamp_match = re.search(r'timestamp:\s*([0-9\-\:T]+)', log)
    timestamp = timestamp_match.group(1) if timestamp_match else datetime.now().isoformat()
    
    return ParsedLog(
        error_type=error_type,
        file=file_name,
        line=line_number,
        service=service,
        timestamp=timestamp
    )

@app.get("/github-commits")
async def fetch_commits():
    if not GITHUB_TOKEN or not GITHUB_REPO_OWNER or not GITHUB_REPO_NAME:
         return {"error": "GitHub credentials missing in .env"}
         
    url = f"https://api.github.com/repos/{GITHUB_REPO_OWNER}/{GITHUB_REPO_NAME}/commits"
    headers = {
        "Authorization": f"Bearer {GITHUB_TOKEN}",
        "Accept": "application/vnd.github.v3+json",
        "X-GitHub-Api-Version": "2022-11-28"
    }
    
    response = requests.get(url, headers=headers, params={"per_page": 10})
    if response.status_code != 200:
        return {"error": f"Failed to fetch commits: {response.text}"}
        
    commits_data = response.json()
    commits_list = []
    
    for c in commits_data:
        # Fetch files for each commit
        commit_sha = c["sha"]
        commit_url = f"https://api.github.com/repos/{GITHUB_REPO_OWNER}/{GITHUB_REPO_NAME}/commits/{commit_sha}"
        commit_resp = requests.get(commit_url, headers=headers)
        
        files_changed = []
        if commit_resp.status_code == 200:
             commit_detail = commit_resp.json()
             files_changed = [f["filename"] for f in commit_detail.get("files", [])]
             
        # Extract Jira ticket if present (e.g. PROJ-101)
        message = c["commit"]["message"]
        jira_match = re.search(r'[A-Z]+-\d+', message)
        jira_ticket = jira_match.group(0) if jira_match else None
             
        commits_list.append({
             "sha": commit_sha[:7],
             "message": message,
             "author": c["commit"]["author"]["name"],
             "date": c["commit"]["author"]["date"],
             "files_changed": files_changed,
             "jira_ticket": jira_ticket
        })
        
    return {"commits": commits_list}

class IncidentContext(BaseModel):
    error_type: str
    file: str
    service: str
    blamed_commit_message: str

@app.post("/explain-incident")
async def explain_incident(context: IncidentContext):
    if not GEMINI_API_KEY:
         return {"explanation": "Gemini API key missing. Cannot generate explanation."}
         
    prompt = f"""
    Incident data:
    - Error Type: {context.error_type}
    - Broken File: {context.file}
    - Affected Service: {context.service}
    - Suspected Commit Message causing this error: {context.blamed_commit_message}
    
    Question: Why did this incident happen and how can we fix it? 
    Please explain briefly in two paragraphs.
    """
    
    try:
        model = genai.GenerativeModel('gemini-2.5-flash')
        response = model.generate_content(prompt)
        return {"explanation": response.text}
    except Exception as e:
        return {"explanation": f"AI Generation failed: {str(e)}"}

@app.get("/")
def read_root():
    return {"status": "ok", "message": "Incident Analyzer API running successfully!"}
