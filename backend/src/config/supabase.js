const { createClient } = require('@supabase/supabase-js');

// Use the SERVICE ROLE key here, not the anon key — this backend runs
// server-side and needs to bypass row-level security to credit/debit
// any freelancer's balance. NEVER ship the service role key to the
// frontend/Lovable app; it only belongs in this backend's environment.
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

module.exports = supabase;
