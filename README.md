# BizManager

Business management platform by Erocore Technologies.

**Platforms:** Native Android app + responsive web dashboard  
**Initial market:** Small businesses  
**Initial currency:** NGN (configurable per business)

## Project structure
- `apps/web` — Next.js dashboard with Supabase authentication and business onboarding
- `apps/android` — Native Android application scaffold (Kotlin + Jetpack Compose)
- `docs` — Product and technical specifications
- `supabase/migrations` — database schema and onboarding automation

## MVP modules
1. Business onboarding and profile
2. Dashboard: sales, expenses, estimated profit
3. Products and inventory
4. Sales and transaction history
5. Expenses
6. Customers and credit/debt records
7. Receipts and reports
8. Staff roles and subscriptions (later MVP milestones)

## Development status
The Supabase project and initial database are provisioned. The web app now includes email/password authentication, cookie-based sessions, first-business onboarding and a protected workspace page. Sales, inventory, expenses, offline sync, payments and production deployment remain in development.

## Security
- Never commit API keys, service-role keys, passwords or signing credentials.
- The browser uses only the Supabase publishable key.
- Enforce tenant isolation in the database using row-level security.
- Validate permissions on the server; hiding UI controls is not authorization.
- Treat financial metrics as estimates until sales, refunds, costs and expenses are reconciled.
