# Kairos: Judge Submission

## 1. Project name

Kairos

## 2. One-line pitch

Kairos is a back office for solo service businesses that turns unpaid fees into reminders and shows cash gaps before they happen.

## 3. Description

Kairos helps solo service businesses, such as tutors and studio owners, track unpaid fees and see cash gaps before rent day. The collections queue leads to an editable WhatsApp reminder with the balance, due date, and UPI ID from the invoice. Owners can share the draft manually or, in a configured private workspace, send an approved WhatsApp Business template and track delivery. Each unpaid invoice has a UPI QR for the current balance, which updates after a payment is recorded. The 30-, 60-, and 90-day cash forecasts use opening cash, expected receipts, and bills. A what-if scenario shows how a delay can change the projected cash cushion. The seeded demo starts with five overdue tuition invoices totalling ₹11,500. Kairos uses Next.js, Prisma, and PostgreSQL.

## 4. The problem and the user

**The user.** Solo service owners who bill customers a monthly fee or a per-session fee. Examples are home tutors and studio owners.

**The problem.**

- Late payments: nobody is tracking who is late or what to chase this week.
- Manual reminders: follow-up is written by hand, one customer at a time, in a chat app.
- No view of cash shortfalls: it is unclear whether next month's rent and bills are covered by expected receipts.

Today these users run the business in a notebook, a spreadsheet, and a chat app. Kairos puts customers, invoices, payments, bills, and the cash outlook in one place and makes follow-up quick.

## 5. Features

- **Customers:** add customers by hand, or import a CSV file.
- **Invoices:** create invoices directly, or generate them from each customer's billing settings.
- **UPI QR:** each invoice has a UPI QR code for the customer to pay.
- **WhatsApp messages:** open or copy a prefilled draft, then confirm the manual send. A configured private workspace supports template sends and delivery tracking.
- **Reminders with tone:** drafts in a friendly, firm, or final tone, in English or Hinglish. Drafts come from a template, or from an AI model when an AI key is set.
- **Bills:** track one-off and monthly bills with due dates.
- **Cash forecast:** projects cash from opening cash, expected receipts, and bills over 30, 60, or 90 days.
- **What-if scenario:** shows how the forecast changes under a different assumption.
- **Payments:** record a payment against an invoice (UPI, cash, or other).
- **Demo sign-in:** "Continue as demo" starts a session for the seeded demo user with no password.

### Finalist demo

1. **Collections.** Use the first overdue invoice in the chase queue to show the balance, due date, and who to follow up with.
2. **WhatsApp.** Draft a friendly message, edit and save it, then show the demo-safe WhatsApp link or copy the draft. The owner can confirm a manual send. A private workspace with Meta credentials can send an approved template and show delivery in the same history.
3. **Payment.** Record a partial payment and return to the invoice to show the revised balance, payment history, and UPI QR code.
4. **Cash runway.** Compare the 30-, 60-, and 90-day horizons, then use the late-payers preset to show how delayed tuition can change the projected cash cushion.

## 6. How Codebenders was used

Kairos was built and verified in the Codebenders IDE, using its phase flow. Part of the project was scaffolded with Antigravity. Build, lint, and test results were checked by running the project scripts (`npm run build`, `npm run lint`, `npm test`) in that environment.

## 7. Business viability

None of the numbers in this section are validated. Every figure is an assumption and is labelled as one.

**Pricing.** A monthly plan per business, at ₹499 per month (assumption). The demo is free, so an owner can try the flow before paying.

**Why switch.** Owners currently track customers in notebooks and spreadsheets and send reminders by hand in WhatsApp. Kairos reduces the time spent writing reminders and shows likely cash shortfalls before they happen. The value is qualitative; no time or money savings are claimed here.

**How to reach users.** Start in WhatsApp and Instagram communities of home tutors and studio owners, where the problem is discussed. Offer the free demo, then ask early users to refer others they know. Expected referral rate: not estimated yet (assumption: to be measured in a small pilot).

**Unit economics.** Assumed monthly variable costs per business:

- Hosting on Vercel and Supabase: ₹0 on free tiers (assumption).
- AI calls for reminder drafts: ₹20 per business per month (assumption).
- Total variable cost: ₹20 per business per month (assumption).

Formula:

- Contribution per business per month = price − variable cost
- Contribution margin = contribution ÷ price

With the assumed price and cost: contribution = ₹499 − ₹20 = ₹479 per business per month (assumption), and contribution margin = ₹479 ÷ ₹499 ≈ 96% (assumption). Free tiers have usage limits, so real hosting cost will rise with more customers; this margin is not validated.

## Links

Live URL: [LIVE_URL]

Repository URL: [REPO_URL]

Demo video URL: [DEMO_VIDEO_URL]
