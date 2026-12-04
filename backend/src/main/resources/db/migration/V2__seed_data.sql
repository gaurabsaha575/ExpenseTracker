-- SpendWise Seed Data: Default Categories & Demo Student Account (demo@spendwise.com / Demo@1234)

-- Default System Categories (user_id IS NULL)
INSERT INTO categories (id, user_id, name, color, icon, is_default) VALUES
(1, NULL, 'Food', '#F97316', 'utensils', TRUE),
(2, NULL, 'Travel', '#06B6D4', 'bus', TRUE),
(3, NULL, 'Books', '#6366F1', 'book-open', TRUE),
(4, NULL, 'Rent', '#8B5CF6', 'home', TRUE),
(5, NULL, 'Entertainment', '#EC4899', 'film', TRUE),
(6, NULL, 'Fees', '#14B8A6', 'graduation-cap', TRUE),
(7, NULL, 'Health', '#EF4444', 'heart-pulse', TRUE),
(8, NULL, 'Others', '#64748B', 'tag', TRUE);

-- Demo User: demo@spendwise.com / Demo@1234 (BCrypt cost 10)
INSERT INTO users (id, full_name, email, password_hash, role, currency, theme_preference, monthly_allowance, overall_monthly_budget, onboarding_completed)
VALUES (1, 'Aarav Sharma', 'demo@spendwise.com', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'USER', 'INR', 'system', 22000.00, 18000.00, TRUE);

-- Demo Incomes (Oct, Nov, Dec 2026)
INSERT INTO incomes (user_id, source, amount, income_date, is_recurring, notes) VALUES
(1, 'Monthly Family Allowance', 18000.00, '2026-10-01', TRUE, 'Monthly living & hostel allowance'),
(1, 'Campus Lab Assistantship', 4500.00, '2026-10-15', TRUE, 'CS department lab stipend'),
(1, 'Monthly Family Allowance', 18000.00, '2026-11-01', TRUE, 'Monthly living & hostel allowance'),
(1, 'Campus Lab Assistantship', 4500.00, '2026-11-15', TRUE, 'CS department lab stipend'),
(1, 'Monthly Family Allowance', 18000.00, '2026-12-01', TRUE, 'Monthly living & hostel allowance'),
(1, 'Campus Lab Assistantship', 4500.00, '2026-12-02', TRUE, 'CS department lab stipend'),
(1, 'Freelance UI Bugfix', 2500.00, '2026-12-03', FALSE, 'Weekend React landing page fix');

-- Demo Expenses (Oct, Nov, Dec 2026)
INSERT INTO expenses (user_id, category_id, title, amount, expense_date, payment_method, notes, receipt_tag, is_recurring, recurring_frequency, next_due_date) VALUES
-- December 2026
(1, 4, 'Hostel & PG Monthly Rent', 7500.00, '2026-12-01', 'UPI', 'December room rent + Wi-Fi', 'RENT-DEC-26', TRUE, 'MONTHLY', '2027-01-01'),
(1, 1, 'Campus Mess & Canteen', 1850.00, '2026-12-01', 'UPI', 'Weekly mess coupon recharge', 'MESS-W1', FALSE, NULL, NULL),
(1, 3, 'Algorithms & System Design E-Book', 680.00, '2026-12-01', 'CARD', 'Exam prep reference', 'AMZ-9921', FALSE, NULL, NULL),
(1, 2, 'Metro Smart Card Top-up', 500.00, '2026-12-02', 'UPI', 'Daily commute pass', 'METRO-DEC', TRUE, 'MONTHLY', '2027-01-02'),
(1, 5, 'Spotify & Cloud Storage', 249.00, '2026-12-02', 'CARD', 'Student plan subscription', 'SUB-DEC', TRUE, 'MONTHLY', '2027-01-02'),
(1, 1, 'Coffee & Sandwich with Study Group', 420.00, '2026-12-02', 'UPI', 'Library cafe session', 'CAFE-104', FALSE, NULL, NULL),
(1, 7, 'Pharmacy & Vitamin Supplements', 390.00, '2026-12-03', 'CASH', 'Cold relief & multivitamins', 'MED-221', FALSE, NULL, NULL),
(1, 1, 'Dinner Bowl & Fresh Juice', 310.00, '2026-12-03', 'UPI', 'Post-lab dinner', 'FOOD-883', FALSE, NULL, NULL),
(1, 6, 'Hackathon Registration Fee', 500.00, '2026-12-03', 'UPI', 'WinterTech 2026 team entry', 'HACK-26', FALSE, NULL, NULL),

-- November 2026
(1, 4, 'Hostel & PG Monthly Rent', 7500.00, '2026-11-01', 'UPI', 'November room rent', 'RENT-NOV-26', TRUE, 'MONTHLY', '2026-12-01'),
(1, 1, 'Campus Mess & Groceries', 3450.00, '2026-11-06', 'UPI', 'November food & snacks', 'MESS-NOV', FALSE, NULL, NULL),
(1, 2, 'Intercity Bus Ticket Home', 920.00, '2026-11-12', 'CARD', 'Weekend trip home', 'BUS-112', FALSE, NULL, NULL),
(1, 3, 'Lab Notebooks & Printouts', 450.00, '2026-11-18', 'CASH', 'Spiral binding & prints', 'PRT-402', FALSE, NULL, NULL),
(1, 5, 'Movie Night & Bowling', 850.00, '2026-11-22', 'UPI', 'End of midterms hangout', 'ENT-901', FALSE, NULL, NULL),
(1, 8, 'Laundry & Room Supplies', 620.00, '2026-11-26', 'CASH', 'Detergent and desk lamp', 'OTH-332', FALSE, NULL, NULL),

-- October 2026
(1, 4, 'Hostel & PG Monthly Rent', 7500.00, '2026-10-01', 'UPI', 'October room rent', 'RENT-OCT-26', TRUE, 'MONTHLY', '2026-11-01'),
(1, 6, 'Semester Exam Form Fee', 1800.00, '2026-10-08', 'BANK_TRANSFER', 'Odd semester university fee', 'UNI-OCT', FALSE, NULL, NULL),
(1, 1, 'Campus Mess & Dining', 3200.00, '2026-10-14', 'UPI', 'October food expenses', 'MESS-OCT', FALSE, NULL, NULL),
(1, 2, 'Metro & Auto Commute', 740.00, '2026-10-20', 'UPI', 'October local travel', 'TRV-OCT', FALSE, NULL, NULL),
(1, 5, 'Concert & Tech Meetup', 1100.00, '2026-10-25', 'CARD', 'College fest pass', 'FEST-26', FALSE, NULL, NULL);

-- Demo Budgets for December 2026
INSERT INTO budgets (user_id, category_id, budget_month, budget_year, amount_limit) VALUES
(1, NULL, 12, 2026, 18000.00),
(1, 1, 12, 2026, 3000.00),
(1, 2, 12, 2026, 1000.00),
(1, 3, 12, 2026, 1200.00),
(1, 4, 12, 2026, 7500.00),
(1, 5, 12, 2026, 1000.00);

-- Reset identity sequences past seeded IDs so new inserts do not collide
ALTER TABLE categories ALTER COLUMN id RESTART WITH 100;
ALTER TABLE users ALTER COLUMN id RESTART WITH 10;
