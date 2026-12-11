import { httpServerHandler } from 'cloudflare:node';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const app = require('./src/app.js');
const port = 8787;

// Cloudflare bridges Express's Node HTTP server to the Workers request lifecycle.
// Keep src/server.js as the regular Node entrypoint for Render/local hosting.
app.listen(port);

export default httpServerHandler({ port });