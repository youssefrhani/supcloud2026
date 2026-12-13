import { createApp } from './app';
import { config } from './config/env';
import { ensureStorageDirs } from './lib/storage';

ensureStorageDirs();

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`SUPCloud API listening on port ${config.port}`);
});

// Large uploads and ZIP downloads can take a while.
server.requestTimeout = 0;

function shutdown() {
  server.close(() => process.exit(0));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
