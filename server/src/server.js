import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import pool from './db.js';
import { requestLogger } from './middleware/requestLogger.js';
import { generalApiLimiter, authLimiter } from './middleware/rateLimiter.js';
import { startWorkers } from './workers/workerRegistry.js';

// Route handlers
import authRoutes from './routes/authRoutes.js';
import tcAuthRoutes from './routes/tcAuthRoutes.js';
import tcRoutes from './routes/tcRoutes.js';
import doRoutes from './routes/doRoutes.js';
import qoRoutes from './routes/qoRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import publicRoutes from './routes/publicRoutes.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Security & Parsing Middlewares
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
// Structured request logger (replaces morgan in production)
app.use(requestLogger);
if (process.env.NODE_ENV !== 'production') app.use(morgan('dev'));
// Global rate limiter (protects all /api routes)
app.use('/api', generalApiLimiter);
// Stricter rate limit on auth endpoints
app.use('/api/auth/login', authLimiter);

// 1. Common Authentication Routes (All Roles)
app.use('/api/auth', authRoutes);

// 2. Training Centre Routes
app.use('/api/tc/auth', tcAuthRoutes);
app.use('/api/tc', tcRoutes);

// 3. District Officer Routes
app.use('/api/do', doRoutes);

// 4. Quality Officer Routes
app.use('/api/qo', qoRoutes);

// 5. State Administrator Routes
app.use('/api/admin', adminRoutes);

// 6. Notification Routes
app.use('/api/notifications', notificationRoutes);

// 7. Public & Partner Verification Routes (Candidate Certificate Verification without login)
app.use('/api/public', publicRoutes);
app.use('/api/partner', publicRoutes);

// Basic health check
app.get('/api/health', async (req, res) => {
  try {
    const dbRes = await pool.query('SELECT NOW()');
    res.json({ status: 'healthy', serverTime: new Date().toISOString(), databaseTime: dbRes.rows[0].now });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Database connection failed', error: error.message });
  }
});

// Detailed health check for monitoring
app.get('/api/health/detailed', async (req, res) => {
  try {
    const { getSystemHealth } = await import('./services/healthService.js');
    const health = await getSystemHealth();
    const statusCode = health.status === 'unhealthy' ? 503 : 200;
    res.status(statusCode).json(health);
  } catch (err) {
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// Root welcome route
app.get('/', (req, res) => {
  res.json({
    message: 'SkillPass API Engine',
    version: '2.0.0',
    endpoints: {
      health: '/api/health',
      auth: '/api/auth/login',
      verification: '/api/public/verify/:token',
    },
  });
});

// Centralized Error Handling Middleware
app.use((err, req, res, next) => {
  console.error('Unhandled API Error:', err);
  if (err.name === 'MulterError') {
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }
  const statusCode = err.status || err.statusCode || 500;
  res.status(statusCode).json({
    error: err.message || 'Internal Server Error',
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  // Start background workers (gracefully handles Redis unavailability)
  startWorkers().catch(err => console.warn('[Workers] Could not start:', err.message));
});
