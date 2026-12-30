# BizManager Web

Next.js web dashboard with Supabase email/password authentication and business onboarding.

## Setup
1. Install dependencies from the repository root: `npm install`.
2. Copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` using the BizManager Supabase project's Connect settings.
4. In Supabase Authentication settings, configure the Site URL and allowed redirect URLs for local and deployed web origins.
5. Run `npm run dev --workspace=bizmanager-web`.

The publishable key is intended for browser use when Row Level Security is correctly configured. Never add a service-role or secret key to a `NEXT_PUBLIC_` variable or commit credentials.

## Current functionality
- Email/password account creation and sign-in.
- Cookie-based Supabase sessions refreshed by Next.js middleware.
- First-business onboarding (NGN and Africa/Lagos defaults).
- Protected dashboard displaying the signed-in user's business workspace.

The operational modules are being implemented incrementally; sales, inventory and reporting are not yet live.
