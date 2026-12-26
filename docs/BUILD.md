# Build and deployment

- Build command: `npm run build`
- Output directory: `dist`
- Runtime: Node.js 22
- Required public environment variables:
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_PUBLISHABLE_KEY`

Do not add Supabase secret or service-role keys to frontend code or repository files.
