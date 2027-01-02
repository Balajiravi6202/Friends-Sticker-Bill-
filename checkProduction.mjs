import { validSecret } from "./dataProtection.js";

// Reject a misconfigured release before it can replace a working production site.
if (
  process.env.VERCEL_ENV === "production" &&
  !validSecret(process.env.BILLING_DATA_KEY)
) {
  throw Error(
    "Set BILLING_DATA_KEY to 32 random bytes encoded as 64 hexadecimal characters in Vercel Production.",
  );
}
