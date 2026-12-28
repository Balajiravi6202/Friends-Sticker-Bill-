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
