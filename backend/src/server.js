const app = require('./app');
const config = require('./config');

if (require.main === module) {
  app.listen(config.port, () => {
    console.log(`Trine payments backend listening on port ${config.port}`);
  });
}

module.exports = app;