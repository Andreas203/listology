# Deploying Listology

Listology runs entirely on free tiers: **Supabase** (database, auth, realtime) and **Vercel** (static hosting plus one daily cron). This guide goes from zero to both phones in about 20 minutes.

> **Free tier limits (checked December 2026)**
>
> | Service | What you get | Watch out for |
> | --- | --- | --- |
> | **Supabase Free** | 500 MB database, 1 GB file storage, 5 GB egress, 50,000 monthly active users, 2 active projects | Projects **pause after 1 week of inactivity**. The daily `/api/keep-alive` cron prevents this. The built-in email sender only sends **2 emails per hour**. |
> | **Vercel Hobby** | Free hosting with automatic deploys from GitHub, cron jobs (max **once per day**, fired at some point within the scheduled hour) | Personal, **non-commercial** use only. |
>
> A shopping list for two people uses a tiny fraction of these limits.

---

## 0. Prerequisites

- A **GitHub** account with access to the repo **https://github.com/Andreas203/listology** (it already exists).
- A **Supabase** account: https://supabase.com/dashboard (sign in with GitHub is easiest).
- A **Vercel** account: https://vercel.com/signup (choose **Hobby**, sign in with GitHub).
- **Node.js 20+** and **Git** installed. Check in PowerShell:

```powershell
node --version
git --version
```

If either is missing:

```powershell
winget install OpenJS.NodeJS.LTS
winget install Git.Git
```

(Close and reopen PowerShell afterwards.)

---

## 1. Create the Supabase project

1. Go to https://supabase.com/dashboard and click **New project**.
2. Pick your organization (the free one created on sign-up). The plan should show **Free**.
3. **Project name:** `listology`.
4. **Database password:** click **Generate a password** and **save it in your password manager**. The app doesn't need it, but you'll want it if you ever connect to the database directly.
5. **Region:** pick the one closest to you (for example *West EU (Ireland)* or *Central EU (Frankfurt)* in Europe).
6. Click **Create new project** and wait 1-2 minutes until the dashboard is ready.

---

## 2. Run the database SQL

1. In the left sidebar, open **SQL Editor**.
2. Click **New query** (the **+** button).
3. Open `supabase/migrations/0001_init.sql` from this repo in your editor, select all (`Ctrl+A`), copy, and paste it into the query window.
4. Click **Run** (or press `Ctrl+Enter`). You should see *Success. No rows returned*.
   - If Supabase warns about "destructive operations" or RLS, read the message and confirm. This SQL is meant to run once on a fresh project.

**Check that it worked:**

- **Table Editor** (left sidebar): the `public` schema shows **4 tables**.
- **Database → Publications**: the `supabase_realtime` row lists the **items** and **stores** tables (click it, or click the tables count, to see which tables are included).

---

## 3. Auth settings

1. Go to **Authentication → Sign In / Providers** (direct link: `https://supabase.com/dashboard/project/_/auth/providers`).
2. Make sure **Email** is enabled. Click it to expand its settings.
3. **Recommended: turn OFF "Confirm email"**, then click **Save**.

**Why:** there are only two of you. With confirmation off, signing up logs you in immediately. You don't depend on email delivery, and you avoid a problem on iPhone: a confirmation link opens in Safari, but a home-screen app has **separate storage from Safari**, so you'd still have to sign in again inside the app.

**Tradeoff:** anyone who finds your URL could create an account with an email address they don't own. They still can't see your list (data is protected by Row Level Security and the join code), so for a private two-person app this is fine.

**Alternative (leave it ON):** sign up in the app, click the link in the confirmation email once (it opens a browser tab you can close), then go back to the app and **sign in** with your email and password.

> **Email rate limit:** Supabase's built-in email sender sends only **2 emails per hour** per project, and it's meant for testing. If you leave confirmation on and you both sign up within the same hour, or you retry a few times, emails will stop arriving for a while. To lift this, configure your own SMTP server under **Authentication → Emails → SMTP Settings**. Turning confirmation off avoids the issue entirely.

You'll set the **Site URL** in step 7, once you have the Vercel URL.

---

## 4. Get the API values

You need two values:

| Value | Where to find it | Goes into |
| --- | --- | --- |
| **Project URL** (`https://xxxx.supabase.co`) | Click the **Connect** button at the top of the project dashboard (also shown under **Project Settings → Data API**) | `VITE_SUPABASE_URL` |
| **Publishable key** (`sb_publishable_...`) | **Project Settings → API Keys** (also in the **Connect** dialog) | `VITE_SUPABASE_ANON_KEY` |

- If your project has no publishable key yet, create one on the **API Keys** page. Alternatively, use the legacy **`anon`** key (a long `eyJ...` string) shown on the same page. Both work.
- The publishable/anon key is **meant to be public**. It ends up in the JavaScript your browser downloads. Your data is protected by Row Level Security policies in the database, not by hiding this key.

> **Never** use the **secret** key (`sb_secret_...`) or the legacy **`service_role`** key in any `VITE_` variable. Those keys bypass all security, and anything prefixed `VITE_` is published to every visitor.

---

## 5. Run locally (optional but recommended)

In PowerShell, from the project folder:

```powershell
cd C:\Users\Andreas\projects\listology
Copy-Item .env.example .env.local
notepad .env.local
```

Fill in the two values from step 4, then save the file. `CRON_SECRET` isn't needed locally:

```ini
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_xxxxxxxxxxxx
```

Install and start:

```powershell
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173), **create an account**, and **create your list**. Add an item to confirm everything works.

> `.env.local` is for your machine only. Make sure `.gitignore` contains `.env.local` (or `*.local`) so it never gets committed.
>
> The `/api/keep-alive` function doesn't run under `npm run dev`. That's expected: it only runs on Vercel.

---

## 6. GitHub repository

The repository already exists at **https://github.com/Andreas203/listology**, and git is already set up locally and connected to it.

To publish your latest changes, run:

```powershell
git add .
git commit -m "Describe your change"
git push
```

Before you commit, confirm that `.env.local` is **not** being committed:

```powershell
git status
```

<details>
<summary>If you ever need to set up git again (new machine, deleted the <code>.git</code> folder)</summary>

```powershell
cd C:\Users\Andreas\projects\listology
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/Andreas203/listology.git
git push -u origin main
```

Or clone a fresh copy instead:

```powershell
git clone https://github.com/Andreas203/listology.git
```

</details>

---

## 7. Deploy on Vercel

1. Go to https://vercel.com/new (or, in the dashboard, **Add New... → Project**).
2. Under **Import Git Repository**, find **`Andreas203/listology`** and click **Import**.
   - If it's not listed, click **Adjust GitHub App Permissions** and give Vercel access to the repo.
3. **Configure Project:**
   - **Framework Preset:** `Vite` (normally detected automatically; `vercel.json` also sets it)
   - **Root Directory:** `./`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Expand **Environment Variables** and add these three:

   | Key | Value |
   | --- | --- |
   | `VITE_SUPABASE_URL` | your Project URL |
   | `VITE_SUPABASE_ANON_KEY` | your publishable (or anon) key |
   | `CRON_SECRET` | a random string (see below) |

   Generate `CRON_SECRET` in PowerShell (64 hex characters, safe for an HTTP header):

   ```powershell
   $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); -join ($b | ForEach-Object { $_.ToString('x2') })
   ```

   Copy the output without any leading or trailing spaces. **Save it in your password manager** too, because you'll need it for the test in step 8.

5. Click **Deploy** and wait about a minute. When it finishes, copy your production URL, for example `https://listology-xxxx.vercel.app` (shown on the project's **Overview** under **Domains**).

6. Back in **Supabase → Authentication → URL Configuration** (`https://supabase.com/dashboard/project/_/auth/url-configuration`):
   - **Site URL:** paste your `https://....vercel.app` URL and click **Save**.
   - Optionally, add `http://localhost:5173` under **Redirect URLs** if you use local development with email confirmation turned on.

**How deploys work from now on:**

- Every `git push` to `main` triggers a new **production** deploy automatically. Pushes to other branches get preview URLs.
- `VITE_` variables are **baked into the JavaScript at build time**. If you change one in **Settings → Environment Variables**, you must redeploy: open **Deployments**, click the **⋯** menu on the latest deployment, choose **Redeploy**, and confirm. The same applies to `CRON_SECRET`: a deployment keeps the value it was built with.

---

## 8. Verify the keep-alive cron

`vercel.json` registers a daily cron job that calls `/api/keep-alive` at **04:00 UTC**. On Hobby, Vercel fires it at some point between 04:00 and 04:59. Cron jobs run only on the **production** deployment.

**Check that it's registered:** open your project in Vercel, go to **Observability** in the sidebar, then **Schedules**, then the **Cron Jobs** tab. `/api/keep-alive` should be listed with schedule `0 4 * * *`. Click **View Logs** to see past runs.

**Test it manually.** In PowerShell, use `curl.exe`, not `curl`, because `curl` is an alias for `Invoke-WebRequest` in Windows PowerShell:

```powershell
curl.exe -i -H "Authorization: Bearer YOUR_CRON_SECRET" https://listology-xxxx.vercel.app/api/keep-alive
```

Expected result: `HTTP/1.1 200` and a body like `{"ok":true,"at":"2026-12-11T10:00:00.123456+00:00"}`.

| You get | Meaning |
| --- | --- |
| `401` `{"ok":false,"error":"Unauthorized"}` | The secret is wrong or has extra spaces, or you changed `CRON_SECRET` without redeploying. |
| `500` `...not set in Vercel env` | `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are missing in Vercel. Add them and redeploy. |
| `500` `Supabase responded 404 ...` | The `ping()` function doesn't exist. Re-run step 2. |
| `500` `Supabase responded 401 ...` | Wrong key. Check `VITE_SUPABASE_ANON_KEY`. |

> Vercel now also offers **Schedules** (in beta), the planned successor to Cron Jobs. The `crons` entry in `vercel.json` keeps working, so you don't need to do anything. If Vercel ever asks you to migrate, the change is in `vercel.json` only: replace `crons` with a `schedules` entry using `"path": "/api/keep-alive"` and `"requestMethod": "GET"`. See https://vercel.com/docs/schedules/migrate-from-cron-jobs.

---

## 9. Install on your phones

**iPhone (must use Safari):**

1. Open your `https://....vercel.app` URL in **Safari**. Chrome or other browsers on iOS may not offer a proper home-screen install.
2. Tap the **Share** button (the square with an arrow), scroll down, and tap **Add to Home Screen**, then **Add**.
3. **Open Listology from the new home-screen icon** and sign in there. The installed app has its own storage, separate from Safari, so signing in within Safari doesn't carry over.

**Android (Chrome):**

1. Open the URL in **Chrome**.
2. Tap **⋮** (top right), then **Add to Home screen** (or **Install app**), then **Install**.
3. Open it from the home screen or app drawer and sign in.

---

## 10. Invite your partner

1. **You:** open the app's settings/menu and find your list's **join code**. Send it to your partner.
2. **Your partner:** installs the app (step 9), taps **Sign up** to create **their own account** (their own email and password), then chooses **Join with code** and enters the code.
3. Add an item on one phone. It should appear on the other within a second or two.

---

## 11. Updating the app

Make your changes, then push:

```powershell
git add .
git commit -m "Describe your change"
git push
```

Vercel redeploys automatically (about 1 minute). Installed apps pick up the new version the **next time they're launched**. If one doesn't, fully close the app (swipe it away in the app switcher) and open it again. Sometimes it takes two launches: one to download the update and one to use it.

---

## 12. Troubleshooting

**App shows a "not configured" screen**
The `VITE_` variables were missing when the app was built. In Vercel, open **Settings → Environment Variables**, check that `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` exist for **Production**, then go to **Deployments**, open the **⋯** menu, and choose **Redeploy**. For local development, check `.env.local` and restart `npm run dev`.

**Sign-up email never arrives**

- The built-in sender is limited to **2 emails/hour**. Wait an hour, or turn **Confirm email** off (step 3).
- Check your spam folder.
- If confirmation is off, no email is sent at all. Just sign in.

**Changes don't sync between phones**

- In Supabase, open **Database → Publications → supabase_realtime** and make sure `items` and `stores` are included. If they aren't, re-run the SQL from step 2 (or toggle the tables on there).
- Pull to refresh, or close and reopen the app. Phones suspend background connections, so the app reconnects when it comes back to the foreground.
- Make sure both of you joined the **same** list (same join code).

**Supabase project is paused**
The dashboard shows a **Paused** banner and the app can't load data. Click **Restore project** (or **Resume**) in the Supabase dashboard and wait a few minutes. Then check why the cron didn't keep it awake: **Vercel → Observability → Schedules → Cron Jobs → View Logs**, and run the manual test from step 8.

**iPhone keeps showing an old version**
Fully close the app (swipe up from the bottom, hold, then swipe the Listology card away) and reopen it. Repeat once if needed. As a last resort, delete the home-screen icon and add it again (step 9). You'll need to sign in again.

**Vercel build fails**
Open the failed deployment in **Deployments** and read the **Build Logs**. Run `npm run build` locally. If it fails there too, fix the error and push again.
