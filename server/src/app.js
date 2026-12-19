import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { auth } from './middleware/auth.js';
import { authRateLimiter } from './middleware/authRateLimiter.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import incidentRoutes from './routes/incidentRoutes.js';
import { getClientOrigin } from './config/clientOrigin.js';

const app = express();
app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({ origin: getClientOrigin() }));
app.use(express.json());

app.get('/api/health', (req, res) => {
  const readyState = mongoose.connection.readyState;
  const stateNames = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  const connected = readyState === 1;
  res.status(connected ? 200 : 503).json({
    status: connected ? 'ok' : 'degraded',
    uptime: process.uptime(),
    database: {
      state: stateNames[readyState] || 'unknown',
      readyState,
      connected
    }
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/incidents', auth, incidentRoutes);
app.use(errorHandler);

export default app;
