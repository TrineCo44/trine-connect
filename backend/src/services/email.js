const supabase = require('../config/supabase');

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function getEmailUrl(path) {
  const baseUrl = process.env.APP_URL;
  if (!baseUrl) throw new Error('APP_URL is not configured');
  const relativePath = typeof path === 'string' && path.startsWith('/') && !path.startsWith('//')
    ? path
    : '/';
  return new URL(relativePath, baseUrl).toString();
}

async function sendResendEmail({ to, title, body, link }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) throw new Error('Resend email credentials are not configured');

  const url = getEmailUrl(link);
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body).replace(/\r?\n/g, '<br>');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: title,
      text: `${title}\n\n${body || ''}\n\nOpen Trine: ${url}`,
      html: `<h1>${safeTitle}</h1><p>${safeBody}</p><p><a href="${escapeHtml(url)}">Open Trine</a></p>`,
    }),
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Resend rejected the email (${response.status}): ${details.slice(0, 500)}`);
  }
}

function preferenceColumnForNotification(kind) {
  if (kind === 'message') return 'new_messages';
  if (kind === 'proposal_received') return 'proposal_updates';
  if (kind === 'milestone_released') return 'milestone_events';
  if (kind === 'withdrawal' || kind === 'wallet_activity' || kind === 'topup') return 'wallet_activity';
  if (kind === 'product_update' || kind === 'product_tip') return 'product_updates';
  // Unknown notification kinds are not silently suppressed.
  return null;
}

async function shouldSendNotificationEmail(row) {
  const { data: notification, error: notificationError } = await supabase
    .from('notifications')
    .select('kind')
    .eq('id', row.notification_id)
    .maybeSingle();
  if (notificationError) throw notificationError;
  if (!notification) return false;

  const preferenceColumn = preferenceColumnForNotification(notification.kind);
  if (!preferenceColumn) return true;

  const { data: preferences, error: preferenceError } = await supabase
    .from('notification_preferences')
    .select(preferenceColumn)
    .eq('user_id', row.user_id)
    .maybeSingle();
  if (preferenceError) throw preferenceError;

  // No saved row means the user's defaults are enabled.
  return preferences ? preferences[preferenceColumn] !== false : true;
}

async function dispatchQueuedEmails() {
  if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL || !process.env.APP_URL) {
    throw new Error('RESEND_API_KEY, RESEND_FROM_EMAIL, and APP_URL must be configured');
  }
  const { data: rows, error } = await supabase.rpc('claim_transactional_emails', { _batch_size: 50 });
  if (error) throw error;

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const row of rows || []) {
    try {
      const allowed = await shouldSendNotificationEmail(row);
      if (!allowed) {
        const { error: skipError } = await supabase.from('email_outbox')
          .update({ status: 'skipped', last_error: null })
          .eq('id', row.id);
        if (skipError) throw skipError;
        skipped += 1;
        continue;
      }

      const { data, error: userError } = await supabase.auth.admin.getUserById(row.user_id);
      if (userError) throw userError;
      if (!data.user?.email) throw new Error('Recipient has no email address');

      await sendResendEmail({
        to: data.user.email,
        title: row.title,
        body: row.body,
        link: row.link,
      });

      const { error: updateError } = await supabase.from('email_outbox')
        .update({ status: 'sent', sent_at: new Date().toISOString(), last_error: null })
        .eq('id', row.id);
      if (updateError) throw updateError;
      sent += 1;
    } catch (error) {
      const retryDelayMinutes = Math.min(60 * 24, 2 ** row.attempts);
      const { error: updateError } = await supabase.from('email_outbox')
        .update({
          status: row.attempts >= 5 ? 'failed' : 'queued',
          next_attempt_at: new Date(Date.now() + retryDelayMinutes * 60_000).toISOString(),
          last_error: String(error.message || error).slice(0, 1000),
        })
        .eq('id', row.id);
      if (updateError) throw updateError;
      console.error(`Transactional email ${row.id} failed`, error);
      failed += 1;
    }
  }
  return { sent, failed, skipped };
}

module.exports = { dispatchQueuedEmails };
