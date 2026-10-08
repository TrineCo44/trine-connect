const express = require('express');
const config = require('./config');
const paymentsRouter = require('./routes/payments');
const payoutsRouter = require('./routes/payouts');
const automationRouter = require('./routes/automation');

const app = express();
app.use(express.json());

app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api/payments', paymentsRouter);
app.use('/api/payouts', payoutsRouter);
app.use('/api/tasks', automationRouter);

app.listen(config.port, () => {
  console.log(`Trine payments backend listening on port ${config.port}`);
});
