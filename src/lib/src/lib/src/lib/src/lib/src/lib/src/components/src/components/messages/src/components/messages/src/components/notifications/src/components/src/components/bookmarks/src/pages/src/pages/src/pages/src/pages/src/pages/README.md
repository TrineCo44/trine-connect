# Trine — Batches 6-9 (written directly, no Lovable credits used)

This covers everything that was still queued: messaging + notifications,
referrals + bookmarks, legal/help pages, and the Arabic/English language
toggle setup.

## Before you start

This code was written without seeing your actual repo, so it follows the
standard conventions a Lovable + Supabase + shadcn/ui project uses. You will
likely need to:

- Adjust the `@/integrations/supabase/client` import path if your Supabase
  client lives somewhere else.
- Adjust `@/components/ui/*` imports if your shadcn component names or paths
  differ.
- Wire the `useCurrentUserId` helper in `Messages.tsx` to however you already
  get the logged-in user elsewhere in the app (you probably already have an
  auth hook — use that instead if so).
- Join against your actual `users`/`profiles` table where marked `// TODO`
  (currently a placeholder "User" name is used for the other party in a
  conversation).
- If earlier batches already added an Arabic translation system (react-i18next
  or similar), use that instead of `src/lib/i18n.ts` to avoid running two
  systems side by side — check `src/` for an existing `i18n` setup first.

## 1. Run the SQL migration

Open your Supabase project → SQL Editor, and run:

```
sql/001_messages_notifications_referrals_bookmarks.sql
```

This creates: `messages`, `notifications`, `referrals`, `bookmarks` — each
with row-level security policies so users can only see their own data.

## 2. Copy the code files into your repo

Match the folder structure below to your `src/` directory:

```
src/lib/messages.ts
src/lib/notifications.ts
src/lib/referrals.ts
src/lib/bookmarks.ts
src/lib/i18n.ts
src/components/messages/ConversationList.tsx
src/components/messages/MessageThread.tsx
src/components/notifications/NotificationBell.tsx
src/components/bookmarks/BookmarkButton.tsx
src/components/LanguageToggle.tsx
src/pages/Messages.tsx
src/pages/Referrals.tsx
src/pages/Terms.tsx
src/pages/Privacy.tsx
src/pages/Help.tsx
```

## 3. Wire up routes

Add these to your router (wherever `/tracker`, `/proposals`, etc. are
already defined):

```tsx
<Route path="/messages" element={<MessagesPage />} />
<Route path="/referrals" element={<ReferralsPage />} />
<Route path="/terms" element={<TermsPage />} />
<Route path="/privacy" element={<PrivacyPage />} />
<Route path="/help" element={<HelpPage />} />
```

## 4. Add the notification bell and language toggle to your nav

In your top nav component, replace the static bell icon with:

```tsx
<NotificationBell userId={currentUserId} />
```

And add the language toggle wherever makes sense (top nav, or account menu):

```tsx
<LanguageToggle />
```

## 5. Wrap the app with LangProvider

In your app root (`App.tsx` or `main.tsx`):

```tsx
import { LangProvider } from "@/lib/i18n";

<LangProvider>
  <App />
</LangProvider>
```

## 6. Trigger notifications from existing actions

Wherever these events already happen in your code (proposal accepted,
milestone funded/delivered/approved/released, dispute raised/resolved),
call `createNotification()` from `src/lib/notifications.ts`. For example,
right after a milestone moves to 'released':

```ts
import { createNotification } from "@/lib/notifications";

await createNotification(
  freelancerId,
  "milestone_released",
  `Your milestone "${milestone.title}" has been released.`,
  jobId
);
```

## 7. Add the bookmark button to job listings

Drop `<BookmarkButton userId={currentUserId} jobId={job.id} />` into your
job card/listing component.

## 8. Update Footer/Settings links

Point your footer or settings menu's "Terms", "Privacy", and "Help" links
to `/terms`, `/privacy`, and `/help`.

## What's NOT included

- Real-time typing indicators or read receipts beyond basic read/unread —
  can be added later if you want it.
- Server-side triggers to auto-create notifications (step 6 above is manual
  — for full automation, this would move into a Supabase Edge Function or
  Postgres trigger later).
- The reward logic for referrals (currently tracks status only — deciding
  what "rewarded" actually gives someone is a business decision, not a
  code one).

Once this is in and working, everything from batches 1-9 will be live —
no more Lovable credits needed for any of it.
