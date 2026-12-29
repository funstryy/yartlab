# YartStudio

YartStudio is a 100% free, creator-first music creation web platform (multitrack browser DAW, live Collab rooms, Revision History, 4-Stem Splitter, Instant Mastering, Sounds, Explore Feed, and My Library) ready to deploy on **Netlify** with real **Supabase Email/Password + Google OAuth** accounts.

## Deploy to Netlify + Enable Google Sign-In

### 1. Create a free Supabase project
1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Open **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql) to create the `profiles` and `projects` tables plus automatic profile creation on Email/Google sign-up.
3. Go to **Project Settings → API** and copy:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public key` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`

### 2. Enable Google Sign-In in Supabase
1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an **OAuth 2.0 Client ID** (Web application).
   - Add your Supabase callback URI as an **Authorized redirect URI**:
     `https://<your-project-ref>.supabase.co/auth/v1/callback`
2. In **Supabase Dashboard → Authentication → Providers → Google**, enable Google and paste your Google Client ID & Client Secret.
3. In **Supabase Dashboard → Authentication → URL Configuration**:
   - Set **Site URL** to your Netlify domain (e.g. `https://yartstudio.netlify.app`).
   - Add `https://yartstudio.netlify.app/auth/callback` (and `http://localhost:3000/auth/callback` for local dev) to **Redirect URLs**.

### 3. Deploy to Netlify
1. Push this folder to GitHub (or deploy directly via Netlify CLI: `npx netlify-cli deploy --prod`).
2. Netlify reads `netlify.toml` automatically (`npm run build` + `@netlify/plugin-nextjs`).
3. In **Netlify → Site configuration → Environment variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Trigger a deploy — real Email/Password sign-up, login, profile updates, and **Continue with Google** work immediately.

## Local Development

```bash
cp .env.example .env.local   # optional: works in local preview mode even without env vars
npm install
npm run dev
npm run check                # ESLint + TypeScript + production build
```
