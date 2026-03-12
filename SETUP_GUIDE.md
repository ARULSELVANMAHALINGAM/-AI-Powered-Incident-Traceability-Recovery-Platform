# 🔑 Access & API Key Setup Guide (100% Free Tiers)

To allow the application to connect to external services during the hackathon, you need to generate API keys. I only need you to fetch these keys and paste them into an `.env` file in our project. 

Here is the step-by-step plan using only **free plans**.

---

## 1. GitHub (Free Plan)
*Purpose: Fetching commits to correlate with the parsed error logs.*

**What you need to do:**
1. Go to [GitHub Developer Settings](https://github.com/settings/tokens).
2. Click **Personal access tokens** -> **Tokens (classic)**.
3. Click **Generate new token** -> **Generate new token (classic)**.
4. Add a **Note** (e.g., "Hackathon API").
5. Set **Expiration** to `7 days` (for security).
6. Check the **`repo`** scope box (this is required to read commit history).
7. Scroll to the bottom and click **Generate token**.
8. **Copy the token immediately** (it starts with `ghp_...`). You won't be able to see it again.

---

## 2. Gemini AI (Google AI Studio - Free Tier)
*Purpose: Providing Natural Language explanations for the incidents.*

**What you need to do:**
1. Go to [Google AI Studio](https://aistudio.google.com/).
2. Sign in with any Google account.
3. In the left-hand menu, click **Get API key**.
4. Click the **Create API key** button -> **Create API key in new project**.
5. **Copy the generated API key**. (The free tier is extremely generous and more than enough for a hackathon).

---

## 3. Amazon DynamoDB (AWS Free Tier) - *Optional*
*Purpose: Persistent database for storing logs and incident data.*

*(Note: Creating an AWS account requires a credit card, even for the free tier. If you prefer, we can completely skip AWS and use a local `incidents.json` file as our database. For a 3-hour Hackathon MVP, a JSON file is highly recommended to save time!)*

**If you still want to use DynamoDB:**
1. Create an [AWS Free Tier Account](https://aws.amazon.com/free/).
2. Search for **IAM** in the top AWS search bar and click it.
3. Go to **Users** (on the left) -> **Create user**.
4. Name the user `hackathon-api`. Click Next.
5. Select **Attach policies directly**. Search for and check `AmazonDynamoDBFullAccess`. Click Next -> Create user.
6. Click on the newly created `hackathon-api` user. Go to the **Security credentials** tab.
7. Scroll down to **Access keys** -> **Create access key**.
8. Select **Application running outside AWS** -> Next -> Create access key.
9. **Copy the `Access key ID` and `Secret access key`**.

---

## 4. Jira (Simulated!)
*Purpose: Display ticket numbers like `PROJ-101`.*

**What you need to do:**
- **Absolutely nothing!** 🚀 As per your simplified architecture, we are strictly *simulating* Jira. We will scan GitHub commit messages for Jira ticket formats (e.g., `PROJ-101`) using regex, and plot them in the UI. No Jira account or API access is needed.

---

## 5. How to give me access:

Once you have gathered the keys, create a new file named `.env` in the root of the project directory (`c:\Users\JASWINPRATHAP N\Downloads\SreeSakthi_ITCT\.env`) and paste this template inside it:

```env
# GitHub Configuration
GITHUB_TOKEN=ghp_your_github_token_here
GITHUB_REPO_OWNER=your_github_username
GITHUB_REPO_NAME=your_repository_name

# Gemini Configuration
GEMINI_API_KEY=your_gemini_api_key_here

# AWS Configuration (Leave blank if you want to use the JSON file fallback)
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_REGION=us-east-1
```

Once you've done this, the backend will automatically pick up the credentials, and we can start building the FastAPI application!
