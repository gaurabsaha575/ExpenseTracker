# SpendWise REST API Reference (`/api/v1`)

Interactive Swagger UI is available at `/swagger-ui.html` and OpenAPI JSON at `/v3/api-docs`.

## Error Response Format
```json
{
  "timestamp": "2026-12-03T18:00:00Z",
  "status": 400,
  "error": "Bad Request",
  "message": "Validation failed",
  "path": "/api/v1/expenses",
  "validationErrors": {
    "amount": "Amount must be greater than zero"
  }
}
```

## Endpoints

### Authentication (`/api/v1/auth`)
- `POST /register` — Register a new student account (`fullName`, `email`, `password`, `currency`)
- `POST /login` — Authenticate and receive JWT `accessToken` + `refreshToken`
- `POST /refresh` — Rotate refresh token and issue new access token
- `POST /logout` — Revoke refresh token
- `POST /forgot-password` — Request password reset token (mock email flow)
- `POST /reset-password` — Reset password using reset token

### Profile & Onboarding (`/api/v1/users/me`)
- `GET /` — Current user profile
- `PUT /` — Update profile, currency, theme, allowance, budget defaults
- `POST /onboarding` — Complete first-login setup
- `PUT /password` — Change password

### Categories (`/api/v1/categories`)
- `GET /` — List default + custom categories
- `POST /` — Create custom category (`name`, `color`, `icon`)
- `PUT /{id}` — Update custom category
- `DELETE /{id}` — Delete custom category

### Expenses (`/api/v1/expenses`)
- `GET /` — Paginated, sorted, filtered list (`search`, `categoryId`, `paymentMethod`, `startDate`, `endDate`, `minAmount`, `maxAmount`, `recurring`, `page`, `size`, `sort`)
- `GET /{id}` — Single expense
- `POST /` — Create expense
- `PUT /{id}` — Update expense
- `DELETE /{id}` — Delete expense
- `GET /recurring` — List recurring expenses
- `GET /export/csv` — Download filtered expenses as CSV
- `GET /export/pdf` — Download filtered expenses as PDF

### Income (`/api/v1/incomes`)
- `GET /` — Paginated income records
- `POST /` — Create income / allowance
- `PUT /{id}` — Update income
- `DELETE /{id}` — Delete income

### Budgets (`/api/v1/budgets`)
- `GET /?month=12&year=2026` — Monthly budgets with `spentAmount`, `remainingAmount`, `percentageUsed`, `alertLevel` (`OK`, `WARNING_80`, `EXCEEDED_100`)
- `POST /` — Create or update overall/category budget
- `PUT /{id}` — Update budget limit
- `DELETE /{id}` — Delete budget

### Analytics (`/api/v1/analytics`)
- `GET /dashboard?month=12&year=2026` — Dashboard summary, daily trend, category donut, alerts, recent transactions
- `GET /reports?months=6` — Daily (30d), weekly (8w), monthly (N months) comparisons & payment breakdown
