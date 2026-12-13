# What changed in this version

## Frontend (design refresh)
- New typeface (Plus Jakarta Sans), refined colour tokens, soft gradient page background, rounder cards, glow on primary buttons
- Sidebar grouped into Overview / Money / Together / Insights / Manage, with icon chips and scrolling on short screens
- Dashboard: Safe-to-Spend is now a full-width hero card with a live progress bar and status pill
- Stat labels use sentence case; dot-grid texture on the login branding panel
- Vendor code split into separate chunks (bundle warning gone, faster first load)
- Reduced-motion support

## Backend
- GlobalExceptionHandler now returns proper 405, 404, 415 and 400 responses
  (previously a GET on a POST endpoint returned 500)

## How to apply
Copy these over your repo, then:
    git add . && git commit -m "Design refresh and API error fixes" && git push origin main
Vercel and Render redeploy automatically.
