# SpendWise Deployment Guide (Neon + Render + Vercel)

This guide walks through deploying **SpendWise** with:
- **PostgreSQL** on **Neon**
- **Spring Boot Backend (Docker)** on **Render**
- **React + Vite Frontend** on **Vercel**

---

## 1. Set Up PostgreSQL on Neon

1. Sign in to [Neon](https://neon.tech) and create a new project (e.g., `spendwise`).
2. Create or select your database (default: `neondb` or `spendwise`).
3. From the Neon dashboard, copy your **host**, **database name**, **username**, and **password**, and build the JDBC URL:
   ```text
   jdbc:postgresql://ep-sweet-union-bi3epb2f-pooler.c-5.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```
   *(Flyway will automatically run `V1__init_schema.sql`, `V2__seed_data.sql`, and `V3__innovative_features.sql` on first backend startup.)*

---

## 2. Deploy the Backend on Render (Docker)

1. Push your repository to GitHub.
2. In [Render](https://render.com), click **New +** → **Web Service** and connect your repository.
3. Configure the service:
   - **Root Directory:** `spendwise/backend`
   - **Runtime:** `Docker`
   - **Dockerfile Path:** `Dockerfile`
   - **Health Check Path:** `/actuator/health`
4. Add the following **Environment Variables** in Render:
   | Key | Value |
   | --- | --- |
   | `SPRING_PROFILES_ACTIVE` | `prod` |
   | `SPRING_DATASOURCE_URL` | `jdbc:postgresql://<your-neon-host>/<your-db-name>?sslmode=require` |
   | `SPRING_DATASOURCE_USERNAME` | `<your-neon-username>` |
   | `SPRING_DATASOURCE_PASSWORD` | `<your-neon-password>` |
   | `JWT_SECRET` | `<strong-random-string-at-least-64-chars>` |
   | `CORS_ALLOWED_ORIGINS` | `http://localhost:5173,https://*.vercel.app` *(update with your exact Vercel domain after step 3)* |
5. Click **Create Web Service**. Once live, verify:
   - Health check: `https://<your-render-service>.onrender.com/actuator/health` → `{"status":"UP"}`
   - Swagger UI: `https://<your-render-service>.onrender.com/swagger-ui.html`

---

## 3. Deploy the Frontend on Vercel

1. In [Vercel](https://vercel.com), click **Add New...** → **Project** and import your GitHub repository.
2. Configure Project Settings:
   - **Root Directory:** `spendwise/frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add the **Environment Variable**:
   - `VITE_API_URL` = `https://<your-render-service>.onrender.com/api/v1`
4. Click **Deploy**.
   - `spendwise/frontend/vercel.json` is already configured with SPA rewrites so refreshing routes like `/dashboard`, `/groups`, or `/parent` works without 404s.

---

## 4. Final CORS Lock-In & Verification

1. Copy your deployed Vercel URL (e.g., `https://spendwise-app.vercel.app`).
2. In Render → **Environment**, update `CORS_ALLOWED_ORIGINS` to include your exact Vercel domain:
   ```text
   https://spendwise-app.vercel.app,https://*.vercel.app
   ```
3. Open your Vercel URL and sign in with the seeded demo account:
   - **Email:** `demo@spendwise.com`
   - **Password:** `Demo@1234`
