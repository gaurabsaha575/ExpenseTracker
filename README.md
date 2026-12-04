# SpendWise — Student Expenditure Tracker

A production-grade, full-stack personal finance and expenditure tracker tailored for students. Built with **Java 21 + Spring Boot 3.3** on the backend and **React 18 + TypeScript + Tailwind CSS + Recharts** on the frontend.

---

## Key Features
- **Authentication & Security**: JWT access + rotating refresh tokens, BCrypt password hashing, forgot/reset password flow (mock email), and per-user data isolation.
- **Expense Management**: Full CRUD, payment methods (`UPI`, `CARD`, `CASH`, `BANK_TRANSFER`), receipt tags, notes, recurring expenses (`WEEKLY`, `MONTHLY`, `YEARLY`), search, multi-filter, sorting, and pagination.
- **Income & Allowance Tracking**: Track monthly allowances, stipends, scholarships, and freelance income.
- **Categories**: 8 default student categories (`Food`, `Travel`, `Books`, `Rent`, `Entertainment`, `Fees`, `Health`, `Others`) plus custom categories with color swatches and icons.
- **Smart Monthly Budgets**: Overall and per-category monthly limits with visual progress bars and automatic alerts at **80%** and **100%**.
- **Dashboard & Analytics**: Stat cards with MoM trends, daily spending area chart, category donut chart, income vs. expense comparisons, and payment method breakdown.
- **CSV & PDF Exports**: One-click server-generated CSV and formatted PDF reports respecting active filters.
- **Modern Fintech UI**: Light & dark mode, collapsible sidebar, onboarding wizard, skeleton loaders, toast notifications, and responsive mobile/tablet/desktop layouts.

---

## Tech Stack
- **Backend**: Java 21, Spring Boot 3.3, Spring Web, Spring Data JPA, Spring Security, JJWT, Flyway, MapStruct, Lombok, springdoc-openapi, OpenPDF, Apache Commons CSV, PostgreSQL 16 (prod), H2 (dev/test), JUnit 5 & Mockito.
- **Frontend**: React 18, Vite, TypeScript, Tailwind CSS, Lucide Icons, React Router, TanStack Query, Axios, React Hook Form + Zod, Recharts, Framer Motion, Sonner.
- **DevOps**: Docker & Docker Compose, Nginx, GitHub Actions CI.

---

## Demo Account
- **Email**: `demo@spendwise.com`
- **Password**: `Demo@1234`
*(Includes 3 months of realistic student expenses, incomes, and budgets pre-seeded via Flyway.)*

---

## Quick Start

### Option 1: Docker Compose (Recommended)
```bash
cd spendwise
docker-compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8080/api/v1`
- Swagger UI: `http://localhost:8080/swagger-ui.html`

### Option 2: Run Locally (Dev Mode with H2)
**Backend:**
```bash
cd spendwise/backend
mvn spring-boot:run
```
**Frontend:**
```bash
cd spendwise/frontend
npm install
npm run dev
```
- Frontend: `http://localhost:5173` (proxies `/api` to `http://localhost:8080`)
- H2 Console: `http://localhost:8080/h2-console`

---

## Documentation
- [Architecture & ER Diagram](docs/architecture.md)
- [REST API Reference](docs/api-docs.md)
- [Postman Collection](docs/spendwise-postman.json)
