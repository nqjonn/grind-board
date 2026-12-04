# 🔥 The Grind Board

A Discord accountability bot plus an animated dashboard for your trading crew.

- Everyone sets **their own rules** (`/rules add`)
- Every day the bot **@'s everyone** at check-in time with a **Check in** button
- People tap the rules they hit, and the channel sees it: "✅ @Jon checked in 5/6 · 🔥 4-day streak"
- Every evening it posts a **group board** of everyone's progress and calls out whoever didn't check in
- **Wins and losses**: after checking in, tap 🟢 Win or 🔴 Loss, type a short title (like "NQ long") and optional P&L. It posts to **#wins** or **#losses** automatically
- **Proof wall**: post photos with `/proof` in Discord or upload them on the website
- **30-day rounds** with a final leaderboard, then an automatic reset
- **Dashboard website** where everyone logs in with Discord and does everything with taps (no commands needed): rules, check-offs, trades, photos. It auto-saves
- **Automatic P&L standings** from every logged trade, plus **recap cards** sized for Instagram Stories
- **Losses never hurt your goal %.** Only your rules count

---

## Step 1: Create the bot (about 5 minutes)

1. Go to **https://discord.com/developers/applications** and sign in.
2. Click **New Application** and name it (e.g. "Grind Board"), then **Create**.
3. In the left menu, click **Bot**.
   - Click **Reset Token**, then **Copy**. This is your `DISCORD_TOKEN`. Keep it secret.
   - No privileged intents are needed. Leave them off.
4. In the left menu, click **OAuth2**, then **URL Generator**.
   - Scopes: check **bot** and **applications.commands**
   - Bot permissions: check **Send Messages**, **Embed Links**, **Attach Files**, **Read Message History**, **View Channels**
   - Copy the URL at the bottom, open it, pick **NqJonn's Community**, and click **Authorize**.
5. Turn on **Log in with Discord** (so nobody has to type commands):
   - Left menu → **OAuth2**. Copy the **Client ID** (`CLIENT_ID`), then **Reset Secret** and copy it (`CLIENT_SECRET`).
   - Under **Redirects**, click **Add Redirect** and paste `https://YOUR-RAILWAY-ADDRESS/auth/callback` (you'll get the address in Step 2, so come back to this), then **Save**.
6. Get your server ID: in Discord, go to **Settings → Advanced → Developer Mode (on)**, then right-click your server icon → **Copy Server ID**. This is your `GUILD_ID`.

## Step 2: Put it online with Railway (about 10 minutes, roughly $5/month)

1. Put this folder on GitHub (a new private repo; drag and drop the files on github.com works).
2. Go to **https://railway.app**, sign in with GitHub, then **New Project → Deploy from GitHub repo** and pick the repo.
3. Open the service, then **Variables**, and add:
   - `DISCORD_TOKEN` = the token from Step 1
   - `GUILD_ID` = your server ID
   - `DATA_DIR` = `/data`
4. Go to **Settings → Networking → Generate Domain**. Copy the address (like `https://grind-board.up.railway.app`).
   - Add variables: `DASHBOARD_URL` = that address, `CLIENT_ID`, `CLIENT_SECRET`, and `DESIGN` = `noir` (the black one), `rings`, `broadcast` or `tape` (whichever look you picked)
   - Go back to the Developer Portal and add the redirect `https://that-address/auth/callback`
5. Right-click the service, choose **Attach Volume**, and set the mount path to `/data`. This keeps everyone's data safe through redeploys.
6. Railway redeploys. Check **Deployments → Logs** for `Logged in as Grind Board#1234`.

## Step 3: Set it up in Discord

1. Make a channel, e.g. `#grind-board`.
2. Run `/setup channel:#grind-board wins_channel:#wins losses_channel:#losses checkin_time:15:30 board_time:21:00`
3. Everyone adds their rules:
   - `/rules add rule:Follow trading rules`
   - `/rules add rule:Post on social media`
   - `/rules add rule:Trade recap`
   - `/rules add rule:Raw live trading video`
   - `/rules add rule:Journal trades`
   - `/rules add rule:Exercise`
4. That's it for commands. Everyone else just opens the site, clicks **Log in with Discord**, and sets up their rules, check-offs, trades and photos there. Everything auto-saves.

---

## Commands

| Command | What it does |
|---|---|
| `/rules add` · `remove` · `list` · `clear` | Manage your own rules (up to 20) |
| `/checkin` | Open your checklist any time |
| `/trade` | Log a win or loss any time (title + P&L), posts to #wins or #losses |
| `/proof image caption result` | Post a photo. Add result Win/Loss to send it to #wins or #losses |
| `/board` | Post today's board now |
| `/mylink` | Your personal dashboard link (logs you in) |
| `/leave` | Leave the board |
| `/setup` *(admin)* | Channel, check-in time, board time |
| `/newround` *(admin)* | End the round early and start fresh |

## Notes
- Times are Central (America/Chicago). Change `TIMEZONE` to switch.
- Anyone with the dashboard address can **view** the board. Checking off rules and uploading photos on the site needs your personal `/mylink` link.
- To run on your own PC instead: install Node 20+, copy `.env.example` to `.env`, fill it in, then run `npm install` and `npm run dev`. It only runs while your PC is on.
