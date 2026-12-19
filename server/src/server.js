import dns from "node:dns";
dns.setServers(["8.8.8.8", "1.1.1.1"]);
import 'dotenv/config';
import { createServer } from 'node:http';
import app from './app.js';
import { connectDB } from './config/db.js';
import { initSockets } from './sockets/index.js';

const port = Number(process.env.PORT || 5000);
const httpServer = createServer(app);

initSockets(httpServer);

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
