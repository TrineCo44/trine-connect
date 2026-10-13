type Translate = (text: string, values?: Record<string, string | number>) => string;
type NotificationCopy = { kind: string; title: string; body: string | null };

/** Localize generated templates, not the sender's name, message, or project title. */
export function notificationCopy(notification: NotificationCopy, translate: Translate) {
  const { kind, title, body } = notification;
  if (kind === "message") return { title, body };
  const localizedTitle = title.startsWith("Withdrawal ")
    ? `${translate("Withdrawal")} ${translate(title.slice(11))}`
    : translate(title);
  if (!body) return { title: localizedTitle, body };

  const templates: [RegExp, string, string[]][] = [
    [/^(.*) applied to "(.*)"$/, "{{name}} applied to \"{{job}}\"", ["name", "job"]],
    [/^You were hired for "(.*)"$/, "You were hired for \"{{job}}\"", ["job"]],
    [/^Your proposal for "(.*)" was declined$/, "Your proposal for \"{{job}}\" was declined", ["job"]],
    [/^"(.*)" is funded — you can start working$/, "\"{{job}}\" is funded — you can start working", ["job"]],
    [/^"(.*)" was marked delivered$/, "\"{{job}}\" was marked delivered", ["job"]],
    [/^Funds for "(.*)" were released to you$/, "Funds for \"{{job}}\" were released to you", ["job"]],
    [/^A dispute was opened on "(.*)"$/, "A dispute was opened on \"{{job}}\"", ["job"]],
    [/^The dispute on "(.*)" was resolved$/, "The dispute on \"{{job}}\" was resolved", ["job"]],
    [/^Milestone: (.*)$/, "Milestone: {{job}}", ["job"]],
    [/^(\d+)\/5 stars$/, "{{rating}}/5 stars", ["rating"]],
  ];
  // Direct invitations carry a user-written title as the entire body.
  const userTitleNotifications = ["You're invited to a job", "You received a direct offer", "Invitation declined", "Invitation accepted — proposal coming", "Offer accepted — fund the milestone to start", "Milestone auto-released — payment released", "Contract cancelled by mutual agreement"];
  if (!userTitleNotifications.includes(title)) {
    for (const [pattern, template, names] of templates) {
      const match = body.match(pattern);
      if (!match) continue;
      const values: Record<string, string> = {};
      names.forEach((name, index) => { values[name] = match[index + 1] ?? ""; });
      return { title: localizedTitle, body: translate(template, values) };
    }
  }
  if (kind === "withdrawal_update") {
    const match = body.match(/^(.*) — ([a-z_]+)$/);
    if (match) return { title: localizedTitle, body: `${match[1]} — ${translate(match[2] ?? "")}` };
  }
  return { title: localizedTitle, body };
}