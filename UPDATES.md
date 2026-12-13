# What changed in this version

## New: unique SpendWise ID and shared groups
- Every user gets a permanent ID like SWID-7K3M9Q at registration (existing users get one automatically on first start).
  It is shown on the Group Splits and Settings pages with Copy and Share buttons.
- Group Splits: add friends by ID (look up and confirm the name before adding) or by name if they have no account.
- Linked friends see the group on their own login, with "You owe", "You are owed", who to pay, and a Pay via UPI button.
- Anyone in a group can add an expense and choose who paid; different people can pay for different things.
- Split types: Equal (pick who shares it), Exact, Percent and Shares. Totals are validated and rounding cents are
  assigned automatically so the split always adds up exactly.
- Minimum-transfer settlement across all members; "I've paid" / "Mark as received" record payments.
- Friends get in-app notifications when added to a group, when an expense is added and when a payment is recorded.

## Mobile
- Groups page rebuilt mobile-first (no sideways overflow, large tap targets, 16px inputs so phones do not zoom).
- Floating mic/assistant buttons no longer cover content; page has bottom padding on phones.

## Design refresh
- New font, colour tokens, grouped sidebar, Safe-to-Spend hero card, split bundles for faster loading.

## Backend
- Flyway V4 migration (user_code column + index). Runs automatically on deploy.
- GlobalExceptionHandler returns proper 405/404/415/400 instead of 500.

## How to apply
    git add . && git commit -m "Unique user IDs, shared group splits, mobile UI" && git push origin main
