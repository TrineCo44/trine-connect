require('dotenv').config();

function required(name, fallback = undefined) {
  const val = process.env[name] ?? fallback;
  return val;
}

module.exports = {
  port: process.env.PORT || 4000,
  appUrl: required('APP_URL'),

  paymob: {
    apiKey: required('PAYMOB_API_KEY'),
    publicKey: required('PAYMOB_PUBLIC_KEY'),
    secretKey: required('PAYMOB_SECRET_KEY'),
    hmacSecret: required('PAYMOB_HMAC_SECRET'),
    integrationIdCard: required('PAYMOB_INTEGRATION_ID_CARD'),
    integrationIdWallet: required('PAYMOB_INTEGRATION_ID_WALLET'),
    notificationUrl: required('PAYMOB_NOTIFICATION_URL'),
    redirectionUrl: required('PAYMOB_REDIRECTION_URL'),
    payoutApiBase: required('PAYMOB_PAYOUT_API_BASE'),
    payoutApiKey: required('PAYMOB_PAYOUT_API_KEY'),
  },
  fx: {
    egpPerUsd: Number(process.env.PAYMOB_EGP_PER_USD),
  },

  paypal: {
    clientId: required('PAYPAL_CLIENT_ID'),
    clientSecret: required('PAYPAL_CLIENT_SECRET'),
    baseUrl:
      process.env.PAYPAL_ENV === 'live'
        ? 'https://api-m.paypal.com'
        : 'https://api-m.sandbox.paypal.com',
  },

  payoneer: {
    programId: required('PAYONEER_PROGRAM_ID'),
    username: required('PAYONEER_API_USERNAME'),
    password: required('PAYONEER_API_PASSWORD'),
  },

  // Countries where PayPal genuinely allows RECEIVING money into a
  // personal/business account and withdrawing it. This is intentionally
  // a small allow-list, not a "block Egypt only" list — the safe default
  // is to assume a country can't receive unless you've verified it can.
  // Update this list only after confirming current PayPal behavior for
  // that country; it changes over time and by account type.
  paypalReceiveAllowedCountries: ['US', 'GB', 'DE', 'FR', 'CA', 'AU', 'NL', 'ES', 'IT', 'PH'],
};
