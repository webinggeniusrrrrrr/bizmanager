# BizManager

Business management platform by Erocore Technologies.

**Platforms:** Native Android app + responsive web dashboard  
**Initial market:** Small businesses  
**Initial currency:** NGN (configurable per business)

## Project structure

- `apps/web` — Next.js web dashboard prototype
- `apps/android` — Native Android application scaffold (Kotlin + Jetpack Compose)
- `docs` — Product and technical specifications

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

The repository starts with a frontend prototype and Android project scaffold. Cloud authentication, database persistence, offline sync, payments and production deployment are not yet configured.

## Web app

See `apps/web/README.md`. The dashboard currently uses sample data and is not connected to a live backend.

## Android app

See `apps/android/README.md`. Open the Android project in Android Studio and use a compatible Android Gradle Plugin/JDK setup.

## Security principles

- Never commit API keys, service-role keys, passwords or signing credentials.
- Enforce tenant isolation in the database using row-level security.
- Validate permissions on the server; hiding UI controls is not authorization.
- Treat dashboard figures as estimates until all sales, refunds, costs and expenses are reconciled.
