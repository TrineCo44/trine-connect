const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseSecretKey) {
  const missing = [
    ...(!supabaseUrl ? ['SUPABASE_URL'] : []),
    ...(!supabaseSecretKey ? ['SUPABASE_SERVICE_ROLE_KEY'] : []),
  ];
  throw new Error(`Missing required Supabase environment variable(s): ${missing.join(', ')}`);
}

// Supabase's newer sb_secret_ keys are API keys, not JWTs. Send them via
// apikey and avoid treating them as a Bearer access token. Legacy service_role
// JWT keys continue to work with the same client.
function createSupabaseFetch(apiKey) {
  return (input, init) => {
    const headers = new Headers(
      typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined,
    );

    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }

    if (apiKey.startsWith('sb_secret_') && headers.get('Authorization') === `Bearer ${apiKey}`) {
      headers.delete('Authorization');
    }

    headers.set('apikey', apiKey);
    return fetch(input, { ...init, headers });
  };
}

const supabase = createClient(supabaseUrl, supabaseSecretKey, {
  global: {
    fetch: createSupabaseFetch(supabaseSecretKey),
  },
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

module.exports = supabase;
