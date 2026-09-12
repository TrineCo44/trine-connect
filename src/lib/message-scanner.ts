/**
 * Scans a chat message for signs someone is trying to move the
 * conversation (or payment) off-platform before a contract exists.
 */

export interface ScanResult {
  flagged: boolean;
  reasons: string[];
  redactedText: string;
}

const PHONE_REGEX = /(\+?\d{1,3}[\s.-]?)?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}/g;
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

const PLATFORM_NAMES = ["whatsapp", "telegram", "signal", "discord", "skype", "imessage", "wechat"];

const PAYMENT_NAMES = [
  "paypal",
  "wise",
  "venmo",
  "zelle",
  "vodafone cash",
  "instapay",
  "bank transfer",
  "wire transfer",
  "crypto",
  "usdt",
  "bitcoin",
];

const OFF_PLATFORM_PHRASES = [
  "let's continue this on",
  "lets continue this on",
  "send me your email",
  "send me your number",
  "send me your contact",
  "we can talk outside",
  "we can move this to",
  "contact me directly",
  "reach me at",
  "let's chat off",
  "lets chat off",
];

function containsAny(lowerText: string, list: string[]): string[] {
  return list.filter((term) => lowerText.includes(term));
}

export function scanMessage(text: string): ScanResult {
  const lower = text.toLowerCase();
  const reasons: string[] = [];
  let redactedText = text;

  if (new RegExp(EMAIL_REGEX.source, "g").test(text)) {
    reasons.push("email_address");
    redactedText = redactedText.replace(new RegExp(EMAIL_REGEX.source, "g"), "[hidden]");
  }
  if (new RegExp(PHONE_REGEX.source, "g").test(redactedText)) {
    reasons.push("phone_number");
    redactedText = redactedText.replace(new RegExp(PHONE_REGEX.source, "g"), "[hidden]");
  }

  const platformHits = containsAny(lower, PLATFORM_NAMES);
  if (platformHits.length) reasons.push(`platform_mention:${platformHits.join(",")}`);

  const paymentHits = containsAny(lower, PAYMENT_NAMES);
  if (paymentHits.length) reasons.push(`payment_mention:${paymentHits.join(",")}`);

  const phraseHits = containsAny(lower, OFF_PLATFORM_PHRASES);
  if (phraseHits.length) reasons.push(`off_platform_phrase:${phraseHits.join(",")}`);

  return {
    flagged: reasons.length > 0,
    reasons,
    redactedText,
  };
}

export type EnforcementMode = "block" | "redact" | "warn";

export function applyEnforcement(
  result: ScanResult,
  mode: EnforcementMode,
  originalText: string,
): { allowed: boolean; textToSend: string; warning: string | null } {
  if (!result.flagged) {
    return { allowed: true, textToSend: originalText, warning: null };
  }

  switch (mode) {
    case "block":
      return {
        allowed: false,
        textToSend: "",
        warning:
          "Sharing contact info or payment details before a contract starts isn't allowed. Keep payments in Trine escrow to stay protected.",
      };
    case "redact":
      return {
        allowed: true,
        textToSend: result.redactedText,
        warning: "Some contact info was hidden from this message to keep you protected.",
      };
    case "warn":
    default:
      return {
        allowed: true,
        textToSend: originalText,
        warning: "Reminder: payments made outside Trine escrow aren't protected if something goes wrong.",
      };
  }
}
