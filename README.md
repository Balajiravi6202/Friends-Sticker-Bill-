# Friends Billing

React billing app for a sticker and signage shop. Create invoices by piece or square foot, record payments and discounts, print, share PNG images and export a CSV.

## Local preview

Use Node.js 22 or newer. From this folder run

```sh
npm ci
npm run build
npm run dev
```

Open http://127.0.0.1:4173 and enter the shop phone and address in Settings. Rebuild and restart after source edits. Bills and invoice numbers are local to one browser profile and origin. Clearing site data removes them. Save PDFs and CSV reports regularly.

## WhatsApp

Save a bill or open it from History. The browser renders the invoice as one or more PNG images on the device. Tap Share to WhatsApp, choose WhatsApp and confirm the recipient. Share only with the customer’s permission. The share payload contains image files only. If file sharing is unavailable, save the PNGs and attach them manually. Print / PDF remains separate.

Vercel uses a static build. The optional PDF Worker is separate and is not called by the image sharing UI. Keep the Worker behind owner-only authentication if used.

## Excel and WhatsApp on Vercel

Each save builds an XLSX snapshot in IndexedDB on the current device. History exports all local bills including prior invoices. Only the explicit Download Excel copy button creates a download. There is no OneDrive sync. Clearing browser data removes local records.

For direct WhatsApp image sending set these production environment variables in Vercel and redeploy. Keep all values server-side.

- WA_TOKEN (Meta access token with WhatsApp messaging access)
- WA_PHONE_ID (sender phone number ID)
- WA_VERSION (supported Graph API version with v prefix)
- WA_IMAGE_TEMPLATE (approved utility template with IMAGE header, fixed body, no variables or buttons)
- WA_LANGUAGE (approved template language code)
- BILLING_SEND_KEY (a unique random secret of 32 bytes or more, separate from Meta credentials)

Open Settings and unlock with the shop send key, never the Meta token. The key is held only for this tab until reload. Restrict deployment access to staff. With permission, tick the consent box for that recipient before saving. Saving starts one template message per PNG page, with no automatic retries. Keep the tab open until it finishes. API acceptance does not prove delivery. Check the business account before retrying an uncertain send. Manual sharing remains available.

## Keep one Excel file

In History, choose Link existing Excel and select the original .xlsx exported by Friends Billing. Allow editing. The app merges matching invoices by invoice number, adds missing bills to History and appends new rows to Bills and Items. Customers totals update in place. Conflicting invoice numbers stop synchronization. Use a single billing device and keep the file closed in desktop Excel while saving. Use Sync now to renew access, re-read the file or catch up after a failed write. Unlink leaves the file and browser history intact.

Create & link once is for a new file. On browsers without file write support, Import a copy merges prior bills into browser storage only. Download Excel copy is a manual backup. Custom worksheets, formulas in billing columns and modified column layouts are unsupported.

## Payments

Payments shows outstanding balances, receipts by payment date, and open invoices at least 30 days old. The age is measured from the invoice date. Choose a bill, select Record payment and enter money already received by cash, UPI or card. This records a receipt and updates the invoice. It does not charge the customer or automatically resend the invoice. Use the image preview to share the updated balance manually.

Payment CSV exports the complete receipt log. Older workbooks without receipt dates treat the previously received amount as a payment on the invoice date. The next Excel update adds a Payment history column to Bills. Sync accepts extensions to a matching history and rejects conflicting payment sequences.

## Smart customer search

In New bill, type at least three digits of a saved Indian mobile number or two characters of a customer name. Select a suggestion to fill both fields. An exact mobile match fills an empty name when the number belongs to one saved name. Shared numbers show separate choices. Matching uses this browser's bill history, including invoices imported from Excel.

The customer card lists previous balances separately from the current bill. Open an unpaid invoice to record money received, then return to the draft. Use rate copies the latest price for the same item description and pricing unit. Piece rates and square-foot rates stay separate.

## UPI QR on bills

In Settings, enable Show QR on bills. Upload a reusable UPI QR with a payee ID and name to preserve the original payment URI, or enter the verified UPI ID and payee name to request the current balance. Confirm the receiver and save. The setting is stored in this browser and applies to new and reopened bills. QR images are decoded locally. Single-use codes and codes with an embedded payment amount are unsupported.

Verify the destination and amount in your UPI app before sharing. Old bill images can still be scanned. Share the latest bill after part payments. Check the bank credit and use Record payment to record the UPI payment manually. Scanning does not confirm a transaction. Fully paid bills have no QR.

## Daily sales and Orders

Sales defaults to the current Indian date. It adds invoice totals for that date and shows the current settlement status of those invoices. Collected uses payment dates and includes collections on older invoices. Customers are grouped by mobile number, or normalized name without a phone. Anonymous walk-ins count per invoice. Select a status or a day in the seven-day chart to narrow the list.

Orders has its own local records and Friends-Orders.xlsx workbook. Saving a booking or changing its status never posts sales or payments. Enter the total order value including all quantities. Completing a job records the date. Reopen moves it back to Pending. Issue the customer invoice separately and include any advance already received.

Use Create & link once on supported browsers to keep an empty new order file updated. Store it separately from the billing workbook. Sync Excel renews write permission when needed. If the file was externally edited the app stops writing to protect those changes. Download Excel makes a separate backup of all three order sheets. Orders sync through the owner account in cloud mode. Excel file permissions stay on the original browser.

## Vercel cloud setup

Private, single-shop installation. Set MONGODB_URI (a dedicated Atlas database user with read/write access to friends_billing), BILLING_EMAIL (the shop owner’s email address) and a strong unique BILLING_PASSWORD of at least 16 characters as sensitive server variables on Production, then redeploy. Use a separate test database for previews. Never commit either value. Sign in using the configured email and password. This app has one owner account, no public registration and no email delivery. Rotate credentials via Vercel, then redeploy to invalidate existing sessions. Sessions expire after 12 hours. With no variables set, the site retains its browser-only mode. With partial configuration, login is blocked.

On the original browser use Backup data before enabling cloud mode. Keep the JSON private. Sign in on the original Vercel URL with the same browser profile. The app automatically merges missing bills and orders and fills missing shop details before opening the dashboard. Originals remain in browser storage. Repeat on each browser that has unique local data. Import is only needed for a separate JSON backup. Matching IDs keep the existing cloud records. Review overlapping numbers before importing from another device. This does not copy UPI settings, API credentials or local Excel permissions. Confirm the receiving account on the new site before collecting payments.

## Cloud records and storage

The first authenticated load upgrades an older shop snapshot inside a MongoDB transaction. The original snapshot stays in the records collection as backup:v1. Each invoice and order has its own document. Customer documents use a normalized phone and name, so shared numbers can have multiple names. Invoice and order details retain their original customer fields. Use an Atlas deployment with transactions. Avoid reverting the backend to the single-document version after upgrade.

The app reads history in pages of up to 1,000 rows and sends only changes. Each write batch is version checked and atomic. Large imports use multiple batches. If interrupted, refresh and retry to merge missing records. Individual rows must still fit a request. All pages are assembled in browser memory, so large histories can take time or exhaust memory on older phones.

Sales shows billing database data and index sizes against the 512 MB free plan, with a warning at 80%. This estimate includes the legacy backup and excludes other databases. Check Atlas for the cluster quota. If database stats are unavailable, the app shows a retry instead of an invented balance.

 Refresh to see other devices' changes before editing. If two devices save from the same version the later writer must refresh and retry. Local Excel files remain linked to the browser where permission was granted. Use Sync now there after another device makes changes.

## Android installation

Open the production site in Android Chrome. Tap Install app at owner sign-in or in Settings. If the browser does not offer its prompt, use the Chrome menu to install on the home screen. Use the original browser profile for existing local records. This is a standalone progressive web app using the same origin and login. It needs a connection for billing and cloud access. The service worker serves a reconnect screen on failed navigation and does not cache API responses or customer data.

## Working on the app

- `App.jsx` owns navigation, unsaved bill state and bill persistence. Keep new storage keys in `cloud.js`.
- `components/` contains the bill editor, line items, payment summary, invoice, history, settings and order form. Use `Field` for controlled inputs and `MobileField` for Indian phone numbers.
- `domain/billing.js` calculates item prices, area, tax and balances. `receipts.js` handles payment history. Use `shared/format.js` for rupees, paise and Indian dates.
- `domain/orderWorkbook.js` manages the separate order workbook and protects external edits. Invoice workbook logic lives in `ledger.js` and `excel.js`.
- `shared/downloads.js` handles browser downloads and CSV escaping. The Android bridge needs time to read blob URLs.

Run `npm ci`, then `npm test` and `npm run build` before pushing. Vercel uses the separate static build in `vercel.json`.

## Customer QR

Sign in to cloud billing and enable UPI in Settings. Add items to a new bill with empty customer fields. Show **Customer QR** to the customer. Scan with a phone camera and open the link in the browser. The customer submits a name and mobile number, then taps **Pay now with UPI**. If the app does not open, use the displayed UPI ID. Check the merchant account before entering money received and saving the bill.

Each link accepts one submission for up to ten minutes. MongoDB uses an expiry index on the separate checkout collection. Keep the QR open until the details appear. Saving the bill keeps the customer in history. No payment or phone ownership verification is performed.

## QR Payments

Open **QR Payments** to display the shop QR immediately. For a static QR the customer enters the amount in their UPI app. Enter the amount in billing and check the merchant account. **Payment Done** saves the receipt directly without a phone number. Choose **Pending** to collect a required Indian mobile number and save the outstanding payment. The optional name field also accepts supported GPay messages for local name and amount suggestions. No automatic bank verification is performed.

This signed-in register uses a separate MongoDB collection, qrPayments. Refresh to see another device's changes. Use CSV for a separate export. Entries do not change invoice balances or daily invoice sales.

Enter the optional UPI transaction ID when recording a receipt or settling a pending payment. The QR register ignores spaces, hyphens and letter case for matching. A unique MongoDB index blocks repeated references across devices. Payments without an ID cannot be checked for duplicates. This check does not verify funds. Confirm the credit in the merchant account before saving. CSV exports include the reference.
