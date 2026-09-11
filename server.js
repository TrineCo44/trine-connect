import 'dotenv/config';
import express from 'express';
import paypal from '@paypal/checkout-server-sdk';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/paypal-config', (req, res) => {
  const configuredClientId = process.env.PAYPAL_CLIENT_ID;
  const hasPlaceholder = !configuredClientId || configuredClientId.startsWith('your_') || configuredClientId === 'YOUR_CLIENT_ID';

  res.json({ clientId: hasPlaceholder ? null : configuredClientId });
});

const clientId = process.env.PAYPAL_CLIENT_ID;
const clientSecret = process.env.PAYPAL_CLIENT_SECRET;

if (!clientId || !clientSecret) {
  console.warn('PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET are not configured.');
}

const environment = new paypal.core.SandboxEnvironment(
  clientId || 'YOUR_CLIENT_ID',
  clientSecret || 'YOUR_CLIENT_SECRET',
);
const client = new paypal.core.PayPalHttpClient(environment);

app.post('/api/orders', async (req, res) => {
  const amount = Number(req.body?.amount ?? 10);

  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'amount must be greater than 0' });
  }

  const request = new paypal.orders.OrdersCreateRequest();
  request.prefer('return=representation');
  request.requestBody({
    intent: 'CAPTURE',
    purchase_units: [{
      amount: {
        currency_code: 'USD',
        value: amount.toFixed(2),
      },
    }],
  });

  try {
    const order = await client.execute(request);
    return res.status(200).json({ id: order.result.id });
  } catch (error) {
    console.error('PayPal order creation failed:', error);
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/orders/:orderID/capture', async (req, res) => {
  const request = new paypal.orders.OrdersCaptureRequest(req.params.orderID);
  request.requestBody({});

  try {
    const capture = await client.execute(request);
    return res.status(200).json(capture.result);
  } catch (error) {
    console.error('PayPal order capture failed:', error);
    return res.status(500).json({ error: error.message });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Server running at http://localhost:${port}`));
