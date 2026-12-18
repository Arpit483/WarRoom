import 'dotenv/config';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import app from './app.js';
import { connectDB } from './config/db.js';

const port = process.env.PORT || 5000;
const httpServer = createServer(app);

// Socket event handlers will be registered here as realtime features are added.
new Server(httpServer, {
  cors: { origin: process.env.CLIENT_URL || false }
});

async function startServer() {
  await connectDB();
  httpServer.listen(port, () => {
    console.log(`WarRoom server listening on port ${port}`);
  });
}

startServer().catch((error) => {
  console.error(`Server startup failed: ${error.message}`);
  process.exitCode = 1;
});
