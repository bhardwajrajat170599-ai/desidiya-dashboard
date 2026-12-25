# DesiDiya Executive Sales Dashboard

A mobile-friendly, password-protected E-Commerce & Quick-Commerce Executive Sales Dashboard tracking **Blinkit**, **Zepto**, **Swiggy**, **BigBasket**, and **Flipkart**.

---

## 1. Google Cloud Service Account Setup (Free)
1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create a new project (e.g., `desidiya-sales`).
2. Enable both APIs under **APIs & Services → Library**:
   - **Google Drive API**
   - **Google Sheets API**
3. Go to **APIs & Services → Credentials → Create Credentials → Service Account**.
4. Name it (e.g., `desidiya-sync`) and click **Done**.
5. Open the created service account, go to **Keys → Add Key → Create new key → JSON**, and download the key file.
6. Copy the service account email (looks like `desidiya-sync@project.iam.gserviceaccount.com`) and **share all 5 Google Drive / Google Sheets trackers** with that email as **Viewer**.

---

## 2. GitHub Setup & Daily Auto-Sync (12:00 PM IST)
1. Push this repository to GitHub (make sure the default branch is `main`).
2. In your GitHub repo, go to **Settings → Secrets and variables → Actions → New repository secret**.
3. Create a secret named **`GOOGLE_CREDENTIALS_JSON`** and paste the entire contents of your downloaded JSON key file.
4. The workflow in `.github/workflows/sync-data.yml` will automatically run every day at **12:00 PM IST** (`06:30 UTC`), pull the latest trackers, regenerate `public/data/*.json`, and commit the updated files back to `main`.
5. You can also trigger it manually anytime from the **Actions** tab → **Sync DesiDiya Sales Data** → **Run workflow**.

---

## 3. Vercel Free Deployment
1. Go to [Vercel](https://vercel.com/) and click **Add New → Project**.
2. Import your GitHub repository.
3. Under **Environment Variables**, add:
   - `DASHBOARD_PASSWORD` — choose a strong password for the executive login screen.
   - *(Optional)* `GITHUB_TOKEN` — a GitHub Personal Access Token with `actions: write` permission to enable the in-app **Sync Now** button.
   - *(Optional)* `GITHUB_REPO` — your repo in `owner/repo` format (e.g., `acme/desidiya-dashboard`).
4. Click **Deploy**. Every time GitHub Actions commits updated JSON files to `public/data/`, Vercel automatically redeploys the site with the fresh data.

---

## 4. Adding the Official DesiDiya Logo
Drop your official logo PNG file into:
```
public/desidiya-logo.png
```
The dashboard automatically displays it in the Navbar and Login screen (and falls back cleanly to the built-in minimalist gold diya flame SVG if missing).

---

## Local Development
```bash
# 1. Generate data from local Excel trackers in /data/
pip install -r requirements.txt
python scripts/sync_data.py --source local

# 2. Run the Next.js dashboard
npm install
npm run dev
```
Default local password in `.env.local` is `desidiya123`.
