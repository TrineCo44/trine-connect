const crypto = require('crypto');
const express = require('express');
const supabase = require('../config/supabase');
const { dispatchQueuedEmails } = require('../services/email');

const router = express.Router();

router.post('/auto-release', async (req, res) => {
  const secret = process.env.AUTO_RELEASE_SECRET;
  const authorization = req.get('authorization') || '';
  const suppliedSecret = authorization.replace(/^Bearer\s+/i, '');

  if (!secret) {
    return res.status(503).json({ error: 'AUTO_RELEASE_SECRET is not configured' });
  }
  const expected = Buffer.from(secret);
  const supplied = Buffer.from(suppliedSecret);
  if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const { data, error } = await supabase.rpc('auto_release_submitted_milestones');
    if (error) throw error;
    return res.json({ releasedCount: data });
  } catch (error) {
    console.error('Automatic milestone release failed', error);
    return res.status(500).json({ error: 'Automatic milestone release failed' });
  }
});

router.post('/dispatch-email', async (req, res) => {
  const secret = process.env.AUTO_RELEASE_SECRET;
  const authorization = req.get('authorization') || '';
  const suppliedSecret = authorization.replace(/^Bearer\s+/i, '');

  if (!secret) {
    return res.status(503).json({ error: 'AUTO_RELEASE_SECRET is not configured' });
  }
  const expected = Buffer.from(secret);
  const supplied = Buffer.from(suppliedSecret);
  if (expected.length !== supplied.length || !crypto.timingSafeEqual(expected, supplied)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const result = await dispatchQueuedEmails();
    return res.json(result);
  } catch (error) {
    console.error('Transactional email dispatch failed', error);
    return res.status(500).json({ error: 'Transactional email dispatch failed' });
  }
});

module.exports = router;
