# Incident Traceability & Recovery Platform

An advanced DevOps intelligence dashboard that ingests system error logs, correlates them with recent Git commits via custom-trained ML models, calculates blame probability scores, and traces dependency chain risks to pinpoint root causes.

---

## 🚀 Key Features

* **Log Telemetry Parsing**: Ingests production logs and extracts file paths, line numbers, error types, and service contexts.
* **Root Cause ML Model**: Predicts the likelihood of a commit causing the incident using a local RandomForest classifier trained on historical data.
* **GitHub Integration**: Fetches commit details, file additions/deletions, code churn, and diff patches.
* **Dependency Chain Risk Profiling**: Pinpoints indirect failures by scanning dependencies and scoring blame for older commits that introduced breaking changes.
* **Enterprise Telemetry Mocking**: Integrates with Datadog APM metrics and Jira ticket workflows for holistic root cause assessment.
* **Interactive React Dashboard**: High-fidelity charts, log explorers, and alert queues for monitoring incident response times and recovery metrics.

---

## 🛠️ Tech Stack

* **Frontend**: React (Vite), Tailwind CSS, Recharts
* **Backend**: FastAPI, Scikit-learn (ML Engine)
* **Database**: Amazon DynamoDB (or local SQLite fallback)
* **API Integrations**: GitHub REST API, Datadog (Mocked), Jira Software (Mocked)

---

## ⚙️ Setup & Installation

### Backend Setup
1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Create and activate a Python virtual environment:
   ```bash
   python -m venv venv
   source venv/Scripts/activate  # On Windows: venv\Scripts\activate
   ```
3. Install the dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Set up environment variables in a `.env` file at the project root (see `.env` template).
5. Start the backend server:
   ```bash
   uvicorn main:app --reload
   ```

### Frontend Setup
1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```
2. Install npm packages:
   ```bash
   npm install
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```

---

## 📊 Machine Learning Model Training

To retrain the RandomForest Classifier on updated historical logs, run the training pipeline script:
```bash
python backend/ml_engine/train.py
```
This updates the serialized model (`root_cause_model.pkl`) to enhance predictive accuracy.
