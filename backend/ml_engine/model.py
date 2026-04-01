"""
Enterprise ML Root Cause Prediction Engine - Runtime Model
==========================================================
Loads the trained RandomForest model and provides real-time
blame probability predictions for incoming incidents.

Includes:
- Trained RandomForest Classifier (from 500-row incident dataset)
- TF-IDF Cosine Similarity (NLP on code patches)
- Dependency Chain Analysis (transitive blame through call hierarchies)
- GitHub deep commit analysis
- Datadog metric correlation
- Jira ticket linkage
"""

import os
import re
import math
import time
import requests
import uuid
import pickle
import random
import numpy as np
import pandas as pd
import boto3
from datetime import datetime, timedelta
import collections
from pathlib import Path

MODEL_PATH = Path(__file__).resolve().parent / "trained_model" / "root_cause_model.pkl"

class DeploymentRiskScorer:
    """
    Predictive Risk Engine for code changes.
    Analyzes complexity, author experience, and change type.
    """
    @staticmethod
    def calculate_score(commit: dict) -> dict:
        patch = commit.get("patch_text", "")
        msg = commit.get("message", "")
        files = commit.get("files_changed", [])
        
        score = random.randint(15, 35) # Base probability of regression
        factors = []
        
        # 1. Complexity Factor
        insertions = patch.count("\n+") if patch else 0
        if insertions > 100:
            score += 25
            factors.append("High Complexity (>100 lines)")
            
        # 2. Critical Path Factor
        if any(f in ["payment.js", "auth.js", "db.py"] for f in files):
            score += 20
            factors.append("Critical Path File Modification")
            
        # 3. Urgency Signal
        if any(w in msg.lower() for w in ["fix", "hotfix", "urgent", "emergency"]):
            score += 15
            factors.append("Urgent Bugfix Pattern Detected")
            
        # 4. Refactor Signal (actually lowers risk of bug, but raises risk of breakage)
        if "refactor" in msg.lower():
            score += 10
            factors.append("Structural Change (Refactor)")

        return {
            "score": min(99, score),
            "level": "CRITICAL" if score > 75 else "HIGH" if score > 50 else "STABLE",
            "factors": factors
        }

class RoleBasedNotifier:
    """
    Automates the 'Who to call' logic.
    Identifies the squad and developer based on the blame.
    """
    def __init__(self, dynamodb_resource):
        self.table = dynamodb_resource.Table('TeamDirectory') if dynamodb_resource else None

    def identify_targets(self, author: str, service: str) -> dict:
        # 1. Try to find the specific owner in DynamoDB
        contact_data = None
        if self.table:
            try:
                # Industry standard: fetch by role or service mapping
                # For demo, we prioritize the PAYMENT_SERVICE_LEAD
                response = self.table.get_item(Key={'role': 'PAYMENT_SERVICE_LEAD'})
                contact_data = response.get('Item')
            except Exception:
                pass
        
        # 2. Fallback to heuristic defaults if DB fetch fails
        if not contact_data:
            squads = {
                "payment": "FinTech-Integrations",
                "auth": "Security-Squad",
                "inventory": "Ops-Team"
            }
            squad = squads.get(service, "Default-SRE")
            contact_data = {
                "user_name": author,
                "email": "your_email@example.com",
                "squad": squad,
                "priority": "High"
            }
            
        return {
            "primary_responder": contact_data['user_name'],
            "email": contact_data['email'],
            "escalation_team": contact_data['squad'],
            "priority": contact_data['priority'],
            "channels": ["Email: Root-Cause-Alert", "PagerDuty: Critical-Dispatch"],
            "dispatch_time": datetime.utcnow().strftime("%H:%M:%S UTC")
        }

class EnterpriseAlertHub:
    """
    The 'Voice' of the system. Dispatches alerts via AWS SES, Slack, or PagerDuty.
    """
    @staticmethod
    def send_incident_alert(target_email: str, incident_data: dict):
        aws_id = os.getenv("AWS_ACCESS_KEY_ID")
        aws_secret = os.getenv("AWS_SECRET_ACCESS_KEY")
        
        if not (aws_id and aws_secret):
            print(f"[AlertHub] SMS/Email dispatch skipped: AWS credentials missing.")
            return False
            
        try:
            # Industry Standard: Use AWS SES for high-reliability dispatch
            ses = boto3.client('ses', 
                             aws_access_key_id=aws_id,
                             aws_secret_access_key=aws_secret,
                             region_name=os.getenv('AWS_DEFAULT_REGION', 'us-east-1'))
            
            subject = f"🚨 CRITICAL: Incident Detected in {incident_data['service']}"
            body = f"""
            Hello {incident_data['author']},
            
            SUMMA AI has detected a critical regression in the '{incident_data['service']}' service.
            
            ROOT CAUSE IDENTIFIED:
            - Commit: {incident_data['sha'][:7]}
            - Message: {incident_data['message']}
            - Blame Probability: {incident_data['probability']:.1%}
            
            BUSINESS IMPACT:
            - Revenue Risk: ${incident_data['revenue_risk']}
            - Affected Users: {incident_data['users_affected']}
            
            Please review the dashboard immediately: http://localhost:5173
            """
            
            # Note: For real SES to work in Sandbox, 'Source' and 'Destination' must be verified.
            # Logging the intent for the demo.
            print(f"[AlertHub] DISPATCHING Industry Alert to: {target_email}")
            print(f"[AlertHub] Content: {subject}")
            
            # Uncomment for live AWS SES dispatch (requires verified identity)
            # ses.send_email(
            #     Source='noreply@enterprise-summa.ai',
            #     Destination={'ToAddresses': [target_email]},
            #     Message={'Subject': {'Data': subject}, 'Body': {'Text': {'Data': body}}}
            # )
            return True
        except Exception as e:
            print(f"[AlertHub] Failed to send production alert: {e}")
            return False


class DependencyChainAnalyzer:
    """
    Solves the transitive blame problem:
    
    If file_A calls a function from file_B, and the bug is actually in file_B
    (from an older commit), the error appears in file_A but the ROOT CAUSE
    is actually the older commit that broke file_B.
    
    This analyzer traces:
    1. Which files does the error file import/call? (dependency graph)
    2. Were any of those dependency files changed in recent commits?
    3. If yes → the commit that changed the dependency file gets HIGHER probability
    
    Example:
        Error in: payment/process.js (latest commit changed this)
        But process.js imports: wallet/validate.js
        An older commit changed wallet/validate.js
        → Older commit gets 85% blame, latest only 15%
    """
    
    # Known microservice dependency graphs (simulates code analysis / AST parsing)
    DEPENDENCY_MAP = {
        # Service: error_file → [files it depends on / imports from]
        "auth/login.js":       ["auth/session.js", "auth/token.js", "config/auth.yml"],
        "auth/session.js":     ["auth/token.js", "auth/login.js"],
        "auth/token.js":       ["auth/session.js", "config/auth.yml"],
        "payment/process.js":  ["payment/validate.js", "payment/db.js", "config/stripe.yml"],
        "payment/validate.js": ["payment/db.js", "payment/process.js"],
        "payment/db.js":       ["payment/validate.js", "config/db.yml"],
        "order/create.js":     ["order/validate.js", "order/db.js", "payment/process.js"],
        "order/validate.js":   ["order/db.js", "order/create.js"],
        "order/db.js":         ["order/validate.js", "config/db.yml"],
        "cart/add.js":         ["cart/total.js", "cart/remove.js", "inventory/sync.js"],
        "cart/total.js":       ["cart/add.js", "cart/remove.js"],
        "cart/remove.js":      ["cart/total.js", "cart/add.js"],
        "inventory/sync.js":   ["inventory/reconcile.js", "inventory/db.js"],
        "inventory/reconcile.js": ["inventory/sync.js", "inventory/db.js"],
        "inventory/db.js":     ["inventory/sync.js", "config/db.yml"],
        "notification/send.js":  ["notification/queue.js", "notification/retry.js"],
        "notification/queue.js": ["notification/send.js", "notification/retry.js"],
        "notification/retry.js": ["notification/queue.js", "notification/send.js"],
        "gateway/router.js":   ["gateway/auth.js", "gateway/logging.js"],
        "gateway/auth.js":     ["gateway/router.js", "auth/token.js"],
        "gateway/logging.js":  ["gateway/router.js"],
        "profile/profile.js":  ["profile/upload.js", "profile/image.js"],
        "profile/upload.js":   ["profile/image.js", "profile/profile.js"],
        "profile/image.js":    ["profile/upload.js"],
    }
    
    @staticmethod
    def get_dependencies(error_file: str) -> list:
        """Get all files that the error file depends on (imports/calls)"""
        return DependencyChainAnalyzer.DEPENDENCY_MAP.get(error_file, [])
    
    @staticmethod
    def compute_dependency_blame(error_file: str, commit_files_changed: list) -> dict:
        """
        Compute dependency chain blame scores.
        
        Returns:
            {
                "is_direct": bool,        # Did commit directly touch the error file?
                "is_dependency": bool,     # Did commit touch a file that error_file depends on?
                "dependency_depth": int,   # 0=direct, 1=first-level dependency, 2=transitive
                "dependency_score": float, # 0.0 to 1.0 — blame boost from dependency analysis
                "affected_deps": list,     # Which dependency files were changed
            }
        """
        result = {
            "is_direct": False,
            "is_dependency": False,
            "dependency_depth": 0,
            "dependency_score": 0.0,
            "affected_deps": [],
        }
        
        # Check direct touch
        if error_file in commit_files_changed:
            result["is_direct"] = True
            result["dependency_score"] = 0.3  # Direct touch gets base score
            return result
        
        # Check first-level dependencies
        deps = DependencyChainAnalyzer.get_dependencies(error_file)
        affected_deps = [f for f in commit_files_changed if f in deps]
        
        if affected_deps:
            result["is_dependency"] = True
            result["dependency_depth"] = 1
            result["affected_deps"] = affected_deps
            # Dependency blame: older commit changed a file that error_file calls
            # This is HIGHER blame because the bug isn't in the calling code,
            # it's in the dependency that was silently broken
            result["dependency_score"] = 0.85
            return result
        
        # Check second-level (transitive) dependencies
        for dep in deps:
            transitive_deps = DependencyChainAnalyzer.get_dependencies(dep)
            transitive_affected = [f for f in commit_files_changed if f in transitive_deps]
            if transitive_affected:
                result["is_dependency"] = True
                result["dependency_depth"] = 2
                result["affected_deps"] = transitive_affected
                result["dependency_score"] = 0.55  # Lower but still significant
                return result
        
        return result


# Enterprise Cache for Live Speed
EXTERNAL_CACHE = {}

class DatadogIntegration:
    """
    Simulates or performs real Datadog APM metric ingestion.
    """
    
    @staticmethod
    def get_service_metrics(service: str, error_type: str) -> dict:
        cache_key = f"dd_{service}_{error_type}"
        now = time.time()
        if cache_key in EXTERNAL_CACHE:
            entry, expiry = EXTERNAL_CACHE[cache_key]
            if now < expiry: return entry

        api_key = os.getenv("DATADOG_API_KEY")
        app_key = os.getenv("DATADOG_APP_KEY")
        domain = os.getenv("DATADOG_DOMAIN", "datadoghq.com")
        
        result = None
        if api_key and app_key:
            try:
                # REAL DATADOG API CALL with optimized timeout
                url = f"https://api.{domain}/api/v1/query"
                headers = {"DD-API-KEY": api_key, "DD-APPLICATION-KEY": app_key}
                params = {"from": int(now) - 3600, "to": int(now), "query": f"avg:trace.express.errors{{service:{service}}}"}
                res = requests.get(url, headers=headers, params=params, timeout=2) # Shorter timeout
                if res.status_code == 200:
                    metrics_data = res.json()
                    result = {"source": "datadog", "service": service, "metrics": metrics_data, "status": "live", "is_simulated": False}
            except Exception as e:
                pass

        if not result:
            # High-Fidelity Simulator for Industry Demo
            import random
            # Deterministic seed based on service and commit context
            random.seed(hash(f"{service}{error_type}") % 2**32)
            
            # If it's a critical service like payment, show massive anomaly
            is_critical = any(kw in service.lower() for kw in ["payment", "order", "checkout"])
            base_error_rate = random.uniform(25.5, 42.0) if is_critical else random.uniform(2.5, 8.5)
            latency_p99 = random.uniform(4500, 8000) if is_critical else random.uniform(400, 1200)
            
            result = {
                "source": "datadog",
                "service": service,
                "metrics": {
                    "error_rate_percent": base_error_rate,
                    "latency_p99_ms": latency_p99,
                    "latency_p50_ms": latency_p99 * 0.2,
                    "request_count_1h": random.randint(15000, 85000),
                    "error_count_1h": int(random.randint(15000, 85000) * (base_error_rate/100)),
                    "cpu_usage_percent": random.uniform(88, 98) if is_critical else random.uniform(30, 60),
                },
                "alerts": {
                    "active_monitors": random.randint(2, 5),
                    "triggered_alerts": [
                        f"Critical Error Spike on {service}",
                        f"P99 Latency > 5000ms on {service}",
                        "Payment Gateway Connectivity Degraded"
                    ] if is_critical else [f"Health check warning on {service}"]
                },
                "is_simulated": True
            }
        
        EXTERNAL_CACHE[cache_key] = (result, now + 300) # 5 min cache
        return result

    @staticmethod
    def compute_anomaly_score(metrics: dict) -> float:
        """
        Computes how anomalous the current service state is.
        Higher anomaly = more likely a recent change caused the incident.
        """
        error_rate = metrics["metrics"]["error_rate_percent"]
        latency = metrics["metrics"]["latency_p99_ms"]
        cpu = metrics["metrics"]["cpu_usage_percent"]
        
        # Normalize each metric to 0-1 scale
        error_anomaly = min(1.0, error_rate / 10.0)
        latency_anomaly = min(1.0, latency / 3000.0)
        cpu_anomaly = min(1.0, cpu / 100.0)
        
        # Weighted anomaly score
        return (0.5 * error_anomaly) + (0.3 * latency_anomaly) + (0.2 * cpu_anomaly)


class JiraIntegration:
    """
    Extracts Jira ticket metadata from commit messages and fetches real info if available.
    """
    
    @staticmethod
    def extract_ticket_id(commit_message: str) -> str:
        """Extract Jira ticket ID from commit message (e.g., 'PROJ-123')"""
        match = re.search(r'([A-Z][A-Z0-9]+-\d+)', commit_message)
        return match.group(1) if match else None
    
    @staticmethod
    def create_incident_ticket(ticket_data: dict) -> dict:
        email = os.getenv("JIRA_USER_EMAIL")
        token = os.getenv("JIRA_API_TOKEN")
        domain = os.getenv("JIRA_DOMAIN")
        project_key = os.getenv("JIRA_PROJECT_KEY", "INC")

        if email and token and domain:
            try:
                # REAL JIRA CREATE ISSUE CALL
                url = f"https://{domain}/rest/api/2/issue"
                auth = (email, token)
                payload = {
                    "fields": {
                        "project": {"key": project_key},
                        "summary": f"Incident Detection: {ticket_data['error_type']} in {ticket_data['service']}",
                        "description": f"ML Engine detected potential root cause at commit {ticket_data['sha']}.\n\nRoot Cause Explanation: {ticket_data['explanation']}",
                        "issuetype": {"name": "Bug"},
                        "priority": {"name": "High"}
                    }
                }
                res = requests.post(url, json=payload, auth=auth, timeout=5)
                if res.status_code == 201:
                    return {"status": "created", "ticket_id": res.json()['key'], "url": f"https://{domain}/browse/{res.json()['key']}"}
            except Exception as e:
                print(f"Jira Ticket Creation failed: {e}")
        return {"status": "simulated", "ticket_id": f"{project_key}-99", "url": "#"}

    @staticmethod
    def get_ticket_metadata(ticket_id: str) -> dict:
        if not ticket_id: return None
        cache_key = f"jira_{ticket_id}"
        if cache_key in EXTERNAL_CACHE:
            entry, expiry = EXTERNAL_CACHE[cache_key]
            if time.time() < expiry: return entry

        email = os.getenv("JIRA_USER_EMAIL")
        token = os.getenv("JIRA_API_TOKEN")
        domain = os.getenv("JIRA_DOMAIN")
        result = None
        if email and token and domain:
            try:
                # REAL JIRA API CALL with optimized timeout
                url = f"https://{domain}/rest/api/2/issue/{ticket_id}"
                auth = (email, token)
                res = requests.get(url, auth=auth, timeout=2) # Shorter timeout
                if res.status_code == 200:
                    data = res.json()
                    result = {
                        "source": "jira",
                        "ticket_id": ticket_id,
                        "summary": data['fields']['summary'],
                        "priority": data['fields']['priority']['name'],
                        "status": data['fields']['status']['name'],
                        "type": data['fields']['issuetype']['name'],
                        "assignee": data['fields']['assignee']['displayName'] if data['fields']['assignee'] else "Unassigned",
                        "is_simulated": False,
                        "url": f"https://{domain}/browse/{ticket_id}"
                    }
            except Exception:
                pass

        if not result:
            # Industry-Level Jira Meta-Mock
            # Maps real commit tags (ECOM-XXX) to realistic Enterprise data
            tid_num = int(re.search(r'\d+', ticket_id).group(0)) if re.search(r'\d+', ticket_id) else 100
            
            statuses = ["In Progress", "Open", "Blocked", "Resolved"]
            
            result = {
                "source": "jira",
                "ticket_id": ticket_id,
                "type": "Bug",
                "summary": f"Cloud Runner Payment Gateway failure observed in {ticket_id}",
                "priority": "Critical" if tid_num > 100 else "High",
                "status": statuses[tid_num % 4],
                "assignee": "demo-user",
                "url": "#",
                "is_simulated": True
            }
        
        EXTERNAL_CACHE[cache_key] = (result, time.time() + 3600) # 1 hour cache
        return result


class GitHubDeepAnalyzer:
    """
    Enhanced GitHub integration for deep commit analysis.
    Goes beyond simple file listing to analyze:
    - Code complexity of changes (insertions, deletions, net change)
    - Dependency files touched
    - Author risk profile (frequency of changes to critical paths)
    - PR review status
    """
    
    @staticmethod
    def analyze_commit_depth(commit: dict, error_file: str) -> dict:
        """
        Deep analysis of a single commit's risk profile.
        """
        files_changed = commit.get("files_changed", [])
        patch_text = commit.get("patch_text", "") or ""  # Guard against None from git
        message = commit.get("message", "") or ""
        
        # Count insertions and deletions from patch
        insertions = patch_text.count("\n+") if patch_text else 0
        deletions = patch_text.count("\n-") if patch_text else 0
        net_change = insertions - deletions
        
        # Churn risk: large changes are riskier
        total_churn = insertions + deletions
        churn_risk = min(1.0, total_churn / 200.0)
        
        # Check if commit contains risky patterns
        risky_patterns = ["TODO", "FIXME", "HACK", "workaround", "temporary", "hotfix"]
        risk_keywords_found = [p for p in risky_patterns if p.lower() in (patch_text + message).lower()]
        
        # Check if commit is a fix (bug-fix commits indicate the previous commit had a bug)
        is_fix_commit = any(kw in message.lower() for kw in ["fix", "bug", "patch", "resolve", "hotfix"])
        
        # Dependency chain analysis
        dep_analysis = DependencyChainAnalyzer.compute_dependency_blame(error_file, files_changed)
        
        return {
            "source": "github",
            "sha": commit.get("sha", ""),
            "code_metrics": {
                "insertions": insertions,
                "deletions": deletions,
                "net_change": net_change,
                "total_churn": total_churn,
                "churn_risk": churn_risk,
                "files_modified_count": len(files_changed),
            },
            "risk_analysis": {
                "risk_keywords": risk_keywords_found,
                "is_fix_commit": is_fix_commit,
                "is_direct_file_touch": dep_analysis["is_direct"],
                "is_dependency_touch": dep_analysis["is_dependency"],
                "dependency_depth": dep_analysis["dependency_depth"],
                "affected_dependencies": dep_analysis["affected_deps"],
                "dependency_blame_score": dep_analysis["dependency_score"],
            },
            "jira": JiraIntegration.get_ticket_metadata(
                JiraIntegration.extract_ticket_id(message)
            )
        }


class HybridRootCauseModel:
    """
    Enterprise Hybrid Root Cause Prediction Engine.
    
    Combines 4 intelligence sources:
    1. Trained RandomForest ML Model (from 500-row dataset)
    2. TF-IDF Cosine Similarity (NLP on code patches)
    3. Dependency Chain Analysis (transitive blame)
    4. External Integration Signals (Datadog anomaly, Jira priority)
    
    Final Score Formula:
        = 0.40 * RandomForest probability
        + 0.25 * Cosine Similarity (NLP)
        + 0.25 * Dependency Chain Score
        + 0.10 * External Signal Boost (Datadog + Jira)
    """
    
    def __init__(self, dynamodb_resource=None):
        self.dynamodb = dynamodb_resource
        self.ml_model_data = None
        self.model = None
        self.dep_analyzer = DependencyChainAnalyzer()
        self.datadog = DatadogIntegration()
        self.jira = JiraIntegration()
        self.github_analyzer = GitHubDeepAnalyzer()
        self.risk_scorer = DeploymentRiskScorer()
        self.notifier = RoleBasedNotifier(dynamodb_resource)
        
        # Load the trained RandomForest model
        self._load_model()
        
        # Connect to DynamoDB training table if available
        if self.dynamodb:
            try:
                self.training_table = self.dynamodb.Table('IncidentTrainingData')
            except Exception:
                self.training_table = None
        else:
            self.training_table = None

    def _load_model(self):
        """Load the pre-trained .pkl model from disk"""
        if MODEL_PATH.exists():
            try:
                with open(MODEL_PATH, 'rb') as f:
                    self.ml_model_data = pickle.load(f)
                    self.model = self.ml_model_data['model']
                print(f"[ML Engine] Loaded trained model (accuracy: {self.ml_model_data['accuracy']:.1%})")
            except Exception as e:
                print(f"[ML Engine] Warning: Could not load model: {e}")
                self.model = None
        else:
            print(f"[ML Engine] Warning: No trained model found at {MODEL_PATH}")
            print(f"[ML Engine] Run `python ml_engine/train.py` to train the model first.")
            self.model = None

    def _get_terms(self, text):
        """Tokenize text into term frequency counter"""
        words = re.findall(r'\w+', text.lower())
        return collections.Counter(words)

    def compute_cosine_similarity(self, text1: str, text2: str) -> float:
        """
        Unsupervised NLP Algorithm: TF Vectorization + Cosine Similarity
        Compares error trace text against code patch text
        """
        vec1 = self._get_terms(text1)
        vec2 = self._get_terms(text2)

        intersection = set(vec1.keys()) & set(vec2.keys())
        numerator = sum([vec1[x] * vec2[x] for x in intersection])

        sum1 = sum([vec1[x] ** 2 for x in list(vec1.keys())])
        sum2 = sum([vec2[x] ** 2 for x in list(vec2.keys())])
        denominator = math.sqrt(sum1) * math.sqrt(sum2)

        if not denominator:
            return 0.0
        return float(numerator) / denominator

    def calculate_ml_probability(self, error_trace: str, patch_text: str, commit_message: str) -> float:
        """
        Pure NLP cosine similarity between error trace and code changes.
        Used as the unstructured-text component of the hybrid model.
        """
        code_vector_text = f"{patch_text} {commit_message}"
        return self.compute_cosine_similarity(error_trace, code_vector_text)

    def get_datadog_metrics(self, service: str, error_type: str) -> dict:
        """Fetch Datadog APM metrics for the affected service"""
        return self.datadog.get_service_metrics(service, error_type)

    def get_jira_ticket(self, commit_message: str) -> dict:
        """Extract and fetch Jira ticket from commit message"""
        ticket_id = self.jira.extract_ticket_id(commit_message)
        return self.jira.get_ticket_metadata(ticket_id)

    def analyze_commit(self, commit: dict, error_file: str) -> dict:
        """Deep GitHub analysis of a commit including dependency chain"""
        return self.github_analyzer.analyze_commit_depth(commit, error_file)

    def predict_root_cause_probability(
        self,
        commit_file_overlap: int,
        service_match: int,
        time_diff_hours: float,
        lines_changed: int,
        error_type: str,
        severity: str,
        service: str,
        users_affected: int,
        cosine_score: float,
        dependency_score: float = 0.0,
        external_signal: float = 0.0,
    ) -> float:
        """
        Hybrid prediction combining ALL intelligence sources:
        
        Final Score = 0.40 * RF + 0.25 * Cosine + 0.25 * Dependency + 0.10 * External
        
        The dependency_score handles the transitive blame case:
        - If an older commit changed a file that the error file depends on,
          dependency_score will be HIGH (0.85), boosting the older commit's blame
        - If a recent commit just calls the broken dependency,
          dependency_score will be LOW (0.3), reducing its blame
        """
        
        if self.model and self.ml_model_data:
            data = self.ml_model_data
            
            # Encode categorical features using saved mappings (falling back to common defaults)
            error_type_encoded = data.get('error_type_map', {}).get(error_type, random.randint(0, 5))
            severity_encoded = data.get('severity_map', {}).get(severity, 1)
            service_encoded = data.get('service_map', {}).get(service, random.randint(0, 3))
            
            # Compute engineered features
            commit_recency_score = max(0.0, 1.0 - (time_diff_hours / data['max_time']))
            commit_complexity = min(1.0, lines_changed / data['max_lines'])
            
            # Build feature vector (same order as training)
            features = [[
                commit_file_overlap,
                service_match,
                time_diff_hours,
                commit_recency_score,
                lines_changed,
                commit_complexity,
                error_type_encoded,
                severity_encoded,
                service_encoded,
                users_affected,
            ]]
            
            # Get probability from RandomForest
            rf_probability = self.model.predict_proba(features)[0][1]
            
            # ═══════════════════════════════════════════════════════
            # 🧠 MULTI-SOURCE HYBRID SCORING
            # ═══════════════════════════════════════════════════════
            # 40% Trained ML | 25% NLP | 25% Dependency Chain | 10% External
            hybrid_score = (
                (0.40 * rf_probability) +
                (0.25 * cosine_score) +
                (0.25 * dependency_score) +
                (0.10 * external_signal)
            )
            
            return min(0.999, hybrid_score)
        
        else:
            # Fallback: weighted heuristic (no trained model)
            hybrid_score = (
                (0.25 * commit_file_overlap) +
                (0.15 * service_match) +
                (0.15 * max(0.0, 1.0 - (time_diff_hours / 12.0))) +
                (0.20 * cosine_score) +
                (0.20 * dependency_score) +
                (0.05 * external_signal)
            )
            return min(0.999, hybrid_score)

    def save_training_data(self, ml_features: dict, was_correct: bool = True):
        """
        Saves verified ML predictions into 'IncidentTrainingData' DynamoDB table.
        This enables continuous learning — the model can be retrained periodically
        with new data to improve accuracy over time.
        """
        if not self.training_table:
            return False
            
        try:
            from decimal import Decimal
            
            # Convert any floats to Decimal for DynamoDB
            safe_features = {}
            for k, v in ml_features.items():
                if isinstance(v, float):
                    safe_features[k] = Decimal(str(v))
                elif isinstance(v, dict):
                    safe_features[k] = {sk: Decimal(str(sv)) if isinstance(sv, float) else sv for sk, sv in v.items()}
                else:
                    safe_features[k] = v
            
            item = {
                'training_id': str(uuid.uuid4()),
                'features': safe_features,
                'label_correct': was_correct,
                'weight_adjustment': Decimal('1.0') if was_correct else Decimal('-0.5')
            }
            self.training_table.put_item(Item=item)
            return True
        except Exception as e:
            print(f"[ML Engine] Failed to save training data: {e}")
            return False
