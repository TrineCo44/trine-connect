export const DISPUTE_REASONS = [
  { value: "not_delivered", labelKey: "dispute.reasons.not_delivered" },
  { value: "quality_mismatch", labelKey: "dispute.reasons.quality_mismatch" },
  { value: "payment_not_received", labelKey: "dispute.reasons.payment_not_received" },
  { value: "other", labelKey: "dispute.reasons.other" },
] as const;

export type DisputeReason = (typeof DISPUTE_REASONS)[number]["value"];

export const REPORT_REASONS = [
  { value: "fake_profile", labelKey: "report.reasons.fake_profile" },
  { value: "scam", labelKey: "report.reasons.scam" },
  { value: "inappropriate", labelKey: "report.reasons.inappropriate" },
  { value: "spam", labelKey: "report.reasons.spam" },
  { value: "other", labelKey: "report.reasons.other" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["value"];
