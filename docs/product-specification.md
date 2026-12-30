# BizManager — Product Specification

## Product vision
Help small businesses manage daily operations from one straightforward platform.

## Platforms
- Android: Kotlin, Jetpack Compose, Room for local persistence.
- Web: Next.js dashboard.
- Backend target: Supabase Auth + PostgreSQL with row-level security.
- Notifications: Firebase Cloud Messaging.
- Subscription payments: payment provider integration after MVP validation.

## Users and roles
- Owner: full access to one or more businesses.
- Manager: operational access configured by the owner.
- Cashier: create sales and view permitted checkout data.
- Staff: only assigned modules and actions.

## Business onboarding
Collect business name, category, country, currency, timezone, contact details and optional logo. Start with NGN as the suggested currency for Nigerian businesses, but do not hard-code it into calculations.

## MVP modules
1. Authentication and business profile.
2. Dashboard with sales, expenses, estimated gross/net profit, debt balance, low-stock count and recent activity.
3. Products and services, categories, purchase cost, selling price and stock quantity.
4. Sales with line items, discounts, payment method and receipt reference.
5. Inventory movements with auditable stock-in/stock-out history.
6. Expenses with categories and dates.
7. Customers, credit sales, repayments and balance history.
8. PDF receipts and basic reports.
9. Staff membership and role permissions.
10. Subscription plans and billing after core workflows are validated.

## Business-specific configuration
Use a configurable workspace. Retail businesses see products and stock; salons can enable services and appointments; restaurants can enable menus and orders; boutiques can track variants such as size and colour. Do not force every business to use every module.

## Key workflows
- Owner creates a business and adds products/services.
- Staff records a sale; stock is reduced through a stock movement.
- Owner records expenses and customer repayments.
- Dashboard and reports derive figures from recorded transactions.
- Android changes sync to the cloud when online; offline writes are queued and reconciled safely.

## Financial definitions
- Sales revenue: completed sales less discounts and refunds.
- Cost of goods sold: cost assigned to items sold.
- Gross profit: net sales revenue minus cost of goods sold.
- Operating expenses: recorded business expenses excluding inventory purchases already included in COGS.
- Net operating estimate: gross profit minus operating expenses.
- Customer receivables: unpaid balances from credit sales.

Never label total sales minus all expenses as verified profit unless inventory costs, refunds and other adjustments are accounted for.

## Non-functional requirements
- Tenant isolation between businesses.
- Server-side authorization and input validation.
- Audit trail for important financial and inventory changes.
- Offline-first Android experience with idempotent sync.
- Accessible, responsive web UI.
- Data export and account deletion workflow.
- Backups, monitoring and error reporting before production.

## Out of scope for first release
Payroll processing, tax filing, bank integrations, automated bookkeeping, multi-currency accounting, and complex restaurant kitchen/POS hardware integrations.
