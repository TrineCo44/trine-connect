export type WithdrawalStatus = "pending" | "processing" | "completed" | "rejected";

const allowedTransitions: Record<WithdrawalStatus, readonly WithdrawalStatus[]> = {
  pending: ["pending", "processing", "completed", "rejected"],
  processing: ["processing", "completed", "rejected"],
  completed: ["completed"],
  rejected: ["rejected"],
};

export function allowedWithdrawalStatuses(current: WithdrawalStatus) {
  return allowedTransitions[current];
}