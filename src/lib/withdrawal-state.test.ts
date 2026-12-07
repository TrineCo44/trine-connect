import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedWithdrawalStatuses } from "./withdrawal-state";

test("pending withdrawals can be processed, completed, or rejected", () => {
  assert.deepEqual(allowedWithdrawalStatuses("pending"), [
    "pending",
    "processing",
    "completed",
    "rejected",
  ]);
});

test("rejected withdrawals cannot be reopened for another refund", () => {
  assert.deepEqual(allowedWithdrawalStatuses("rejected"), ["rejected"]);
  assert.equal(allowedWithdrawalStatuses("rejected").includes("pending"), false);
});

test("processing withdrawals can only remain processing or close", () => {
  assert.deepEqual(allowedWithdrawalStatuses("processing"), [
    "processing",
    "completed",
    "rejected",
  ]);
});