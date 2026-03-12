# MVP Architecture & Implementation Plan

## 1. Product Overview
The product is an **Incident Correlation and AI Explanation Dashboard**. It ingests error logs, parses them, correlates the errors with recent GitHub commits, calculates a "Blame Probability Score", tracks impact metrics, and provides natural language explanation of the incident using the Gemini API.

**Target for Hackathon:** 3-Hour MVP focusing strictly on the core 7 features.

## 2. Technology Stack
- **Frontend:** React, Tailwind CSS, Recharts (for charts/impact dashboard) -> *Running locally or via Vercel*
- **Backend:** Python, FastAPI -> *Running locally*
- **Database:** Amazon DynamoDB (or a JSON fallback for local MVP)
- **AI Integrations:** Gemini API
- **External Tools:** GitHub API (Real API integration), Jira (Simulated)

## 3. System Architecture Layers

### Layer 1: Data Ingestion
* **Feature 1: Log Paste UI** - A React textarea allowing users to paste error logs directly.
* **Feature 2: Log Parser API** - FastAPI POST endpoint (`/parse-log`) using Python regex to extract: `error_type`, `file`, `line`, `service`, `timestamp`.

### Layer 2: Analysis & Correlation
* **Feature 3: GitHub Commit Fetch** - FastAPI GET endpoint (`/github-commits`) that talks to the GitHub API to fetch the last 10 commits and their changed files.
* **Feature 4: Commit Matching & Blame Score** - Matches the file from the parsed log against changed files in commits and assigns a percentage score based on matching, recentness, and size.

### Layer 3: Insight Layer
* **Feature 5: Incident Dashboard (Impact Calculation)** - UI dashboard showing the parsed error, blamed commit, and calculated impact metrics (Users affected, Error rate, Failed requests, etc.).
* **Feature 6: Incident Similarity Engine** - Briefly checks historical/hardcoded incidents and displays similar past occurrences.
* **Feature 7: AI Explanation** - A specific "Why did this happen?" button on the frontend that queries the Gemini API with the incident context and returns a brief explanation.

## 4. System Design Flow
1. **User** pastes log in **React UI**.
2. **React** POSTs to **FastAPI Backend** (`/parse-log`).
3. **FastAPI** parses the log, queries the **GitHub API** for commits, and runs a matching mechanism.
4. **Blame Engine** scores the commits.
5. (Optional/Background) Data is stored in **DynamoDB**.
6. The compiled `Incident Object` is returned to the **React UI**.
7. User can request further details via Natural Language Query hitting the **Gemini API**.

## 5. Development Scope Constraints
**Do NOT Build:**
- Slack Integration
- Real Jira API
- Webhooks
- Rollback automation
- Complex login/auth systems

**Next Steps to Commence Development:**
1. Initialize the FastAPI backend and configure endpoints.
2. Initialize the React frontend and setup Tailwind & Recharts.
3. Configure AWS DynamoDB credentials / setup fallback JSON mechanism.
4. Build out the 7 MVP features sequentially.
