import { test } from "node:test";
import assert from "node:assert/strict";
import { notificationCopy } from "./notifications";
import phrases from "./ui-ar.json";
import en from "./en.json";
import ar from "./ar.json";
import { ui } from "./ui";
import { dirFor } from "./index";

const arabic = (text: string, values?: Record<string, string | number>) => {
  const result = (phrases as Record<string, string>)[text] ?? text;
  return result.replace(/\{\{(\w+)\}\}/g, (match, key: string) => String(values?.[key] ?? match));
};

test("Arabic notification templates preserve a freelancer name and user-written job title", () => {
  assert.deepEqual(notificationCopy({ kind: "proposal_received", title: "New proposal received", body: 'Justin applied to "My English project"' }, arabic), {
    title: "تم استلام عرض جديد", body: 'قدّم Justin عرضًا على "My English project"',
  });
});

test("Language switching never translates user-authored messages or names", () => {
  const message = { kind: "message", title: "Dashboard", body: "Save job" };
  assert.deepEqual(notificationCopy(message, arabic), { title: "Dashboard", body: "Save job" });
});

test("Direct invitation bodies remain user-authored even when matching a template", () => {
  assert.equal(notificationCopy({ kind: "system", title: "You're invited to a job", body: "Milestone: Dashboard" }, arabic).body, "Milestone: Dashboard");
});

test("Arabic UI uses right-to-left direction and English uses left-to-right", () => {
  assert.equal(dirFor("ar"), "rtl");
  assert.equal(dirFor("ar-EG"), "rtl");
  assert.equal(dirFor("en"), "ltr");
});

test("New public client profile labels have Arabic translations", () => {
  for (const label of ["Client on Trine", "Hiring activity", "Client details", "Completed projects", "Elsewhere online"]) {
    assert.notEqual(arabic(label), label, `Missing Arabic translation for: ${label}`);
  }
});


function missingTranslationKeys(source: Record<string, unknown>, translated: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(source).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    const candidate = translated[key];
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return missingTranslationKeys(value as Record<string, unknown>, (candidate ?? {}) as Record<string, unknown>, path);
    }
    return candidate === undefined ? [path] : [];
  });
}

test("Arabic translation tree covers every English platform translation key", () => {
  assert.deepEqual(missingTranslationKeys(en as Record<string, unknown>, ar as Record<string, unknown>), []);
});

test("Arabic legal footer labels and platform phrases are translated", () => {
  for (const label of ["Privacy", "Terms", "Legal"]) {
    assert.notEqual(arabic(label), label, `Missing Arabic translation for: ${label}`);
  }
});

test("Arabic UI interpolations use Arabic-Indic numerals", () => {
  assert.equal(ui("{{count}} answers", { count: 1234 }, "ar"), "١٬٢٣٤ إجابة");
});


function translationStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(translationStrings);
  if (value && typeof value === "object") return Object.values(value).flatMap(translationStrings);
  return [];
}

test("Arabic translation copy uses Arabic-Indic digits for static numbers", () => {
  const allArabicCopy = [...translationStrings(ar), ...translationStrings(phrases)];
  const latinDigitCopy = allArabicCopy.filter((value) => /[0-9]/.test(value));
  assert.deepEqual(latinDigitCopy, []);
});

test("TRINE Pay legal disclosures have Arabic translations", () => {
  const legalCopy = [
    "9. TRINE Pay and payment information",
    "TRINE Pay is the payment-orchestration and transaction-record layer within the marketplace. TRINE may record payment requests, provider references, transaction statuses, wallet accounting entries, payout requests, fees, refunds and dispute adjustments so users can view an auditable payment history. These internal records are bookkeeping records; a wallet balance or ledger entry is not a bank deposit, stored-value account, or proof that funds are held in a segregated account.",
    "Where a payment method is enabled, the actual card processing, custody, settlement, escrow holding or payout is performed by the relevant third-party payment provider or other appropriately licensed financial institution under its own terms and privacy notice. TRINE does not itself issue cards, accept deposits as a bank, or provide regulated e-money services. Payment methods and countries may be unavailable until provider onboarding, legal review and operational approval are complete.",
    "10. TRINE Pay, payment providers and transaction records",
    "TRINE Pay provides payment orchestration, payment-status tracking and internal transaction accounting within TRINE. Its wallet and ledger screens are records of amounts attributed to your account; they are not bank accounts, deposits, stored-value accounts, or a guarantee that funds are held in a segregated account.",
    "Payment methods are offered only where the relevant provider has been onboarded and approved for the applicable country, currency and transaction type. A method may be paused, limited or removed for legal, security, technical or provider reasons. TRINE may request identity or business verification before enabling payment features or processing withdrawals."
  ];
  for (const copy of legalCopy) assert.notEqual(ui(copy, {}, "ar"), copy, `Missing Arabic legal translation: ${copy.slice(0, 60)}`);
});
