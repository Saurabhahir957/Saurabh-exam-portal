# Setup Guide

## Prerequisites

- Node.js 22+
- npm 10+

## Local Development (Synthetic Adapter Mode)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create `.env.local`:
   ```env
   VITE_APP_MODE=local
   VITE_INSTITUTION_NAME=SAURABH EXAM PORTAL
   ```
3. Start the dev server:
   ```bash
   npm run dev
   ```
4. Use the clearly labeled local synthetic test accounts shown on the login pages (`student.demo@saurabh-portal.local` / `Student@1234` and `admin.demo@saurabh-portal.local` / `Admin@1234`).

## Production Mode (Live Supabase)

Set `VITE_APP_MODE=supabase`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`. Production builds never fall back to synthetic test data and display a configuration error if credentials are missing.
