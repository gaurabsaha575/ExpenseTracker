# SpendWise — System Architecture & ER Diagram

## High-Level Architecture

```mermaid
flowchart LR
    User["Student Browser (React 18 + Vite)"] -->|HTTPS / REST JSON| Nginx["Nginx Reverse Proxy"]
    Nginx -->|"/api/v1/*"| API["Spring Boot 3.3 (Java 21)"]
    API -->|JWT Filter| Security["Spring Security + JJWT"]
    API -->|JPA / Hibernate| DB[("PostgreSQL 16 / H2")]
    API -->|Flyway| Migrations["db/migration/*.sql"]
```

## Layered Backend Design
1. **Controller Layer (`com.spendwise.controller`)**: Stateless REST endpoints under `/api/v1`, Bean Validation (`@Valid`), OpenAPI annotations, zero business logic.
2. **Service Layer (`com.spendwise.service.impl`)**: Transactional business logic, ownership checks (`userId`), CSV/PDF export generation, budget threshold calculations (`80%` / `100%`).
3. **Repository Layer (`com.spendwise.repository`)**: Spring Data JPA + `JpaSpecificationExecutor` for dynamic search/filter/sort/pagination.
4. **Security Layer (`com.spendwise.security`)**: Stateless JWT access tokens + rotating refresh tokens stored in `refresh_tokens`, BCrypt password hashing.

## Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ EXPENSES : records
    USERS ||--o{ INCOMES : receives
    USERS ||--o{ BUDGETS : configures
    USERS ||--o{ CATEGORIES : creates
    USERS ||--o{ REFRESH_TOKENS : owns
    USERS ||--o{ PASSWORD_RESET_TOKENS : requests
    CATEGORIES ||--o{ EXPENSES : classifies
    CATEGORIES ||--o{ BUDGETS : scopes

    USERS {
        bigint id PK
        string full_name
        string email UK
        string password_hash
        string role
        string currency
        decimal monthly_allowance
        decimal overall_monthly_budget
        boolean onboarding_completed
    }
    CATEGORIES {
        bigint id PK
        bigint user_id FK
        string name
        string color
        string icon
        boolean is_default
    }
    EXPENSES {
        bigint id PK
        bigint user_id FK
        bigint category_id FK
        string title
        decimal amount
        date expense_date
        string payment_method
        string receipt_tag
        boolean is_recurring
        string recurring_frequency
        date next_due_date
    }
    INCOMES {
        bigint id PK
        bigint user_id FK
        string source
        decimal amount
        date income_date
        boolean is_recurring
    }
    BUDGETS {
        bigint id PK
        bigint user_id FK
        bigint category_id FK
        int budget_month
        int budget_year
        decimal amount_limit
    }
```
