# Pickup & Delivery CRM - Vercel Deploy Guide

**Stack:** static `index.html` + Vercel serverless API
**Database:** Neon Postgres (Vercel Storage -> Neon, free tier)
**POD files (photo/PDF):** Vercel Blob
**Login:** ek shared password (APP_PASSWORD)

## Deploy (10 min)

1. Is folder ko GitHub repo me push karo (ya `npx vercel` se direct deploy).
2. vercel.com -> **Add New Project** -> repo import -> Deploy.
3. Project -> **Storage** tab:
   - **Create Database -> Neon (Postgres)** -> Connect to project. `DATABASE_URL` auto-add ho jayega.
   - **Create Database -> Blob** -> Connect. `BLOB_READ_WRITE_TOKEN` auto-add ho jayega.
4. Project -> **Settings -> Environment Variables** me ye 2 add karo:
   - `APP_PASSWORD` = jo password team ko dena hai
   - `AUTH_SECRET` = koi bhi lamba random string (32+ chars)
5. **Deployments -> Redeploy** (taaki env vars apply ho jayein).
6. URL kholo -> password daalo -> kaam shuru. Table apne aap ban jati hai (`docs`).

## Notes

- Sync: har ~8 sec me auto-refresh + tab wapas khulne par turant. Multi-user me kaam karta hai.
- POD limit: 4 MB per file (Vercel limit). Photos phone se upload karte waqt app khud chhoti (compress) kar deti hai. PDF 4 MB tak.
- Password 30 din tak yaad rehta hai; Logout button header me hai.
- Purana data (jo claude.ai artifact me tha) migrate karna ho to bata dena, import script bana dunga.
- Local test: `npm i -g vercel && vercel dev` (env vars `vercel env pull` se aa jayenge).

## Files

- `index.html` - poora app (mobile + tablet responsive)
- `api/login.js` - password login, signed token
- `api/db.js` - read/write data (Postgres)
- `api/upload.js` - POD upload/delete (Blob)
- `lib/` - auth + db helpers
