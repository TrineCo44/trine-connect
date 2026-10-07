import { createHmac, timingSafeEqual } from "crypto";

export function smileBase() {
  return process.env["SMILE_ID_ENV"] === "live"
    ? "https://api.smileidentity.com"
    : "https://testapi.smileidentity.com";
}

export function smileSignature(timestamp: string) {
  const partnerId = process.env["SMILE_ID_PARTNER_ID"]!;
  const apiKey = process.env["SMILE_ID_API_KEY"]!;
  return createHmac("sha256", apiKey)
    .update(timestamp + partnerId + "sid_request")
    .digest("base64");
}

export function verifySmileSignature(timestamp: string, signature: string) {
  if (!timestamp || !signature) return false;
  const expected = Buffer.from(smileSignature(timestamp));
  const got = Buffer.from(signature);
  return expected.length === got.length && timingSafeEqual(expected, got);
}

export const APPROVED_CODES = new Set(["0810", "1210", "1012", "1020"]);
export const REJECTED_CODES = new Set(["0811", "0812", "1211", "1213", "1013", "1022"]);
