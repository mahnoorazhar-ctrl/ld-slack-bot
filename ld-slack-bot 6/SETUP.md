# L&D Slack Bot — Full Setup Guide

This bot lets employees ask L&D questions via Slack DMs and get answers based on your document library stored in Google Drive.

---

## Architecture Overview

```
Employee DMs the bot
        ↓
  Slack receives it
        ↓
  Your server (Railway/Render)
        ↓
  Fetches docs from Google Drive (every 30 min)
        ↓
  Sends question + docs to Claude API
        ↓
  Claude answers → sent back to employee in Slack
```

---

## Step 1: Create a Slack App

1. Go to https://api.slack.com/apps → **Create New App** → **From Scratch**
2. Name it (e.g. "L&D Assistant") and pick your workspace
3. Go to **Socket Mode** → Enable it → Create an App-Level Token with `connections:write` scope → **Save the `xapp-...` token**
4. Go to **OAuth & Permissions** → Add these Bot Token Scopes:
   - `chat:write`
   - `im:history`
   - `im:read`
   - `im:write`
   - `commands` (for the /refresh-ld command)
5. Go to **Event Subscriptions** → Enable → Subscribe to bot events:
   - `message.im`
6. Go to **Slash Commands** → Create `/refresh-ld` command (description: "Refresh the L&D document library")
7. Go to **Install App** → Install to Workspace → **Save the `xoxb-...` Bot Token**
8. Go to **Basic Information** → **Save the Signing Secret**

---

## Step 2: Set Up Google Drive

### Create a folder
1. In Google Drive, create a new folder (e.g. "L&D Library")
2. Copy the folder ID from the URL: `drive.google.com/drive/folders/THIS_IS_THE_ID`

### Create a Service Account (so the bot can read your files)
1. Go to https://console.cloud.google.com/
2. Create a new project (or use existing)
3. Enable the **Google Drive API** (APIs & Services → Enable APIs)
4. Go to **IAM & Admin → Service Accounts** → Create Service Account
5. Name it (e.g. "ld-bot-reader"), no special roles needed
6. Click on the service account → **Keys** tab → **Add Key → JSON** → Download it
7. Open the downloaded JSON file — you'll paste this into your `.env`

### Share the folder with the service account
1. Open your L&D folder in Google Drive
2. Click **Share**
3. Paste the service account email (looks like `name@project.iam.gserviceaccount.com`)
4. Set permission to **Viewer** → Share

Now anything you put in that folder will be accessible to the bot!

---

## Step 3: Supported File Formats

You can add any of these to your Google Drive L&D folder:
- ✅ **Google Docs** (native, best option)
- ✅ **Word Documents** (.docx)
- ✅ **Plain Text** (.txt)
- ✅ **Markdown** (.md)

**For Notion:** Export pages as Markdown or PDF, convert to .txt or .docx, and upload to the Drive folder.

---

## Step 4: Deploy to Railway (Recommended)

1. Push this code to a GitHub repository
2. Go to https://railway.app → New Project → **Deploy from GitHub Repo**
3. Select your repo
4. Go to **Variables** and add all values from `.env.example`:
   - `SLACK_BOT_TOKEN`
   - `SLACK_SIGNING_SECRET`
   - `SLACK_APP_TOKEN`
   - `ANTHROPIC_API_KEY`
   - `GOOGLE_DRIVE_FOLDER_ID`
   - `GOOGLE_SERVICE_ACCOUNT_JSON` (paste the entire contents of your service account JSON file)
5. Railway will auto-deploy. Your bot will be live!

### Alternative: Run locally (for testing)
```bash
cp .env.example .env
# Fill in your values in .env
npm install
npm start
```

---

## Step 5: Test It

1. In Slack, find your bot (search its name)
2. Send it a DM: "What training programs do we offer?"
3. It should respond based on your documents!

---

## Keeping Your Library Updated

Simply **add, edit, or delete files** in your Google Drive L&D folder. The bot automatically refreshes its knowledge every **30 minutes**.

To force an immediate refresh, use the slash command in any Slack channel:
```
/refresh-ld
```

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Bot doesn't respond | Check Railway logs, verify all env vars are set |
| "No documents found" | Check service account has Viewer access to the Drive folder |
| Wrong answers | Review document content; make sure docs are clear and well-structured |
| Slow responses | Normal for first message after 30min (re-loading docs) |

---

## Optional Enhancements (Future)

- **Notion API integration** — connect directly instead of manual export
- **Vector search (RAG)** — for very large libraries (500+ pages)
- **Usage analytics** — track what questions are being asked
- **Multi-language support** — answer in employee's language
