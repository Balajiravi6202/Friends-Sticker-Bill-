# Friends Billing

React billing app for a sticker and signage shop. Create invoices by piece or square foot, record payments and discounts, print, share PDFs and export a CSV.

## Local preview

Use Node.js 22 or newer. From this folder run

```sh
npm ci
npm run build
npm run dev
```

Open http://127.0.0.1:4173 and enter the shop phone and address in Settings. Rebuild and restart after source edits. Bills and invoice numbers are local to one browser profile and origin. Clearing site data removes them. Save PDFs and CSV reports regularly.

## WhatsApp

Local preview uses manual sending. With customer consent, enter an Indian mobile number and save to open a WhatsApp draft. Confirm the recipient and tap Send. Share the PDF separately with the share button.

The build produces an ES module Worker at dist/server/index.js. Keep it behind owner-only authentication. Never expose the sending endpoint publicly. For automatic sending configure WA_TOKEN as a server secret and set WA_PHONE_ID, WA_VERSION, WA_TEMPLATE and WA_LANGUAGE in the Worker environment. Use a supported Graph API version with the v prefix and an approved template with a document header and fixed body without parameters. Only enable this after verifying recipient consent. API acceptance does not confirm delivery. No credentials or customer records are included.
