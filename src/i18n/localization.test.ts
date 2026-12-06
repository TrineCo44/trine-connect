import { test } from "node:test";
import assert from "node:assert/strict";
import { notificationCopy } from "./notifications";
import phrases from "./ui-ar.json";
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
