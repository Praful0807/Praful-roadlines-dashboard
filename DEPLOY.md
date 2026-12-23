# Deploy from Windows: Supabase + Vercel
No Docker, Java or Maven needed on your PC. Install Git and Node first:
`winget install Git.Git` and `winget install OpenJS.NodeJS.LTS`, then reopen VS Code.

## 1. Supabase
Create a project (region near Mumbai) and save the database password.
Click **Connect**, choose **Session pooler** and note the host, port and user.

## 2. GitHub
Create an empty **private** repository, then in the project folder:

    git init
    git add .
    git commit -m "Praful Roadlines"
    git branch -M main
    git remote add origin YOUR-REPO-URL
    git push -u origin main

## 3. Backend on Vercel
Add New > Project, import the repo, set **Root Directory** to `backend`. Environment variables:

| Name | Value |
|---|---|
| DB_URL | jdbc:postgresql://POOLER-HOST:5432/postgres?sslmode=require |
| DB_USER | the pooler user (postgres.xxxx) |
| DB_PASSWORD | your Supabase database password |
| APP_PASSWORD | a new password for opening the dashboard |
| SPRING_FLYWAY_LOCATIONS | classpath:db/migration,classpath:db/demo (demo data; use a separate database for real data) |

Deploy. Open `https://YOUR-BACKEND.vercel.app/actuator/health` and expect `UP`.

## 4. Frontend on Vercel
In `frontend/vercel.json` replace YOUR-BACKEND with the real address, then commit and push.
Add New > Project, same repo, **Root Directory** `frontend`, framework Vite. Deploy.
Open `/#intelligence`, sign in as `admin` with APP_PASSWORD and click **Run analysis**.
