# SAURABH EXAM PORTAL

An institutional academic examination platform built with **React, TypeScript, Vite, KaTeX, SVG Geometry Engine, jsPDF, and Supabase**.

## Key Capabilities

- **Role-Based Authentication:** Separate Student and Administrator portals backed by Supabase Auth, RLS, and server-side role enforcement.
- **Student Examination Engine:** Server-authoritative countdown timer (persists across refresh), question palette, mark for review, auto-save, offline queue recovery, and auto-submit on expiry.
- **Interactive Geometry Construction Engine:** Point, line, segment, digital ruler (cm), digital compass, circle, arc, protractor, angle/distance measurement, perpendicular/parallel lines, midpoint, angle bisector, triangle, undo/redo, zoom/pan, grid snapping, JSON+SVG save, and handwritten image upload.
- **Maharashtra State Board 10th SSC Seed Exam:** Complete original 40-mark, 45-minute Geometry assessment covering Pythagoras Theorem (10m), Geometric Mean (5m), Circle & Tangents (10m), and Geometric Constructions (15m).
- **Evaluation & Reporting:** Idempotent automatic grading for objective types, rubric-guided manual evaluation for proofs & constructions, PDF report cards, and formula-safe CSV exports.
- **Administrator API:** Authenticated Supabase Edge Function (`admin-exam-api`) + OpenAPI 3.1.0 spec (`docs/openapi.yaml`) for ChatGPT integration.

## Quick Start (Local Development Adapter)

```bash
npm install
cp .env.example .env.local
# Ensure VITE_APP_MODE=local in .env.local for synthetic test data
npm run dev
```

See [SETUP.md](./SETUP.md) for detailed instructions and [SUPABASE-HANDOVER.md](./SUPABASE-HANDOVER.md) for live Supabase backend configuration.
