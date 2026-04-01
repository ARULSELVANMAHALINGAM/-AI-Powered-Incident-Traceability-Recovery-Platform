# Hackathon Pitch & Features Guide

## What You Have Built (The 7 Core Features Completed)

1. **Log Ingestion UI**
   - A React textarea for manual log pasting.
   - **PLUS:** A "Live Mode" that continuously listens for incoming crash reports automatically via the API.

2. **Backend Log Parser API**
   - A Python/FastAPI endpoint (`POST /parse-log`) running custom Regex to extract Error Types, Files, Lines, and Timestamps from messy text strings.
   - A stateful memory cache (`GET /latest-incident`) to power the Live Mode feature.

3. **Commit Correlation Engine**
   - A backend script that reads the local `.git` repository and pulls the metadata of the last 10 code commits dynamically instead of using a hardcoded mock.

4. **Blame Probability Score Algorithm**
   - A custom matching algorithm that compares the parsed "Broken File" with the specific "Files Altered" inside every Git commit.
   - It calculates a percentage (e.g., 65%) to pinpoint the developer who likely broke the code.

5. **Jira Simulation Linker**
   - Regex extraction inside the python backend that parses Git Commit messages for ticket numbers (like `PROJ-101`) and successfully maps them directly to the UI.

6. **Dynamic Impact Dashboard**
   - A highly aesthetic UI built with React, TailwindCSS, and Recharts. 
   - Uses math to accurately calculate *Users Affected* and *Failed Requests* based on the severity of the commit blame score.

7. **AI Natural Language Context (Gemini API)**
   - Secure and dynamic AI prompt generation.
   - Takes all calculated context and passes it securely to `gemini-2.5-flash` to return a human-readable explanation of why the crash happened and how to fix it without looking at the code.

---

## How "Live Mode" Works in a Real Hosted World

If you deploy this Dashboard to production (e.g., Vercel for the frontend, Render/AWS for the backend) instead of running it on your laptop:

### The Architecture:
1. Your **Dashboard Backend** will exist at a real URL (e.g., `https://my-dashboard-api.com`).
2. Your **Real Website** (the one you are monitoring) will run somewhere else on the internet.
3. Inside the **Real Website**, you install a Global Error Handler. When the real website crashes, instead of crashing silently, it executes an HTTP POST request sending the stack trace to `https://my-dashboard-api.com/parse-log`.
4. Your **Dashboard Frontend** (with Live Mode turned ON) is quietly running a `setInterval` or `WebSocket` connection, silently asking the backend, "Do you have any new incidents?" every 2 seconds.
5. Once the Backend receives the crash POST request from the real website, it updates its state. The Frontend polls immediately after, grabs the new crash, runs the Blame calculation against the GitHub repo, and throws red flashing lights across the screen automatically. 

### Why is this valuable?
It means the **On-Call Engineer** doesn't need to dig through complex AWS CloudWatch or Datadog logs manually. They just keep this Dashboard open on a monitor, wait for the AI to scream at them, read the generated explanation, and instantly know which code file to fix.
