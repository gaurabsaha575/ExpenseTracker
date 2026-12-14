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

---

# Update 3: Friends, Trip Chat, Savings

## Unique ID everywhere
- ID chip on the Dashboard, in the top-right profile menu (with Copy), on Friends, Group Splits and Settings.
- Existing accounts get their ID automatically (start-up back-fill, and again the first time they open the app).

## Friends (new page)
- Invite link `https://<your-site>/add-friend/SWID-XXXXXX`, shared with one tap on WhatsApp (also Copy ID / Copy link / system share).
- Opening the link sends the friend to login or register first, then back to the request screen.
- Friend requests with accept / decline / cancel, plus in-app notifications.
- Group Splits and Trip Chat let you pick people straight from your friends list.

## Trip Chat (new page)
- Group chat per trip group; create a trip group and pick friends in one step.
- Offline-safe: messages are saved on the phone and sent automatically when the network returns;
  the server ignores duplicates, and the last messages stay readable offline.
- Messages arrive within a few seconds (polling). Unread dot on chats.

## Savings (new page)
- Accounts: Bank, Cash, Wallet, UPI, Fixed deposit, Other, each with a balance.
- "I spent" deducts from the chosen account (what, where, when). Balance can never go negative.
- Optional "also add to my expenses" keeps the dashboard and budgets accurate.
- Edit or delete a transaction and the balance is corrected automatically.

## Backend
- Flyway V5 migration (friendships, group_messages, savings_accounts, savings_transactions).
- New endpoints: /api/v1/friends, /api/v1/chat, /api/v1/savings (see Swagger).

---

# Update 4: Install SpendWise as a phone app (PWA)

- Proper app icons (192, 512, maskable, Apple touch icon), full manifest with name, colours, home-screen shortcuts
  (Add expense, Savings, Trip chat, Group splits) and screenshots for the install sheet.
- Install options: card on the Settings page, dismissible banner on the phone dashboard, and the sidebar button.
  Android/Chrome/Edge: one-tap Install. iPhone: step-by-step Add to Home Screen. Other browsers: short instructions.
- Service worker v2: app shell saved for offline use, new versions load automatically, API calls are never cached.
- Verified in Chromium: no installability errors, app shell opens offline.

---

# Update 5: Chat that works without internet

- **Nearby mode** (Trip Chat, "Nearby" button): phones chat directly with each other with no internet and no server.
  They only need the same Wi-Fi or one person's phone hotspot (a hotspot works without mobile data).
  One phone hosts and shows a QR code, friends scan it and show their reply QR back (or copy/paste the code).
  The host relays messages so everyone in the room receives them.
- Messages sent while nearby are also saved in the outbox and uploaded when the internet returns; the server and
  the nearby copy are merged by message id, so nothing shows twice.
- **Offline login fix**: opening the app with no internet no longer signs you out. The saved profile is used and you only
  sign out if the server says your login expired.
- Chat times now convert correctly to your local time.
- Verified in Chromium: pairing over a local connection, two-way messages with the internet fully cut, QR codes decode
  to the exact code, and the app opens offline and stays signed in.
- Needs a real-phone check: some Wi-Fi networks block devices from seeing each other (client isolation). Phone hotspots
  normally allow it. This is a browser feature, so true no-Wi-Fi chat (Bluetooth) would need a native Android app.
