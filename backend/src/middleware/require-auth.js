const supabase = require('../config/supabase');

async function requireAuth(req, res, next) {
  const authorization = req.get('authorization') || '';
  const match = authorization.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const { data, error } = await supabase.auth.getUser(match[1]);
    if (error || !data.user) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }

    req.user = data.user;
    return next();
  } catch (error) {
    console.error('Payment API authentication failed', error);
    return res.status(503).json({ error: 'Authentication service unavailable' });
  }
}

module.exports = requireAuth;
