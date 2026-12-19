import { mongoUri, hosted, isLocal, isTest, providersDisabled } from './configs/runtime.js';
import express from "express";
import cors from "cors";

import mongoose from "mongoose";
import morgan from "morgan";
import helmet from "helmet";

import protect from './middleware/authMiddleware.js';
import userRouter from "./routes/userRoutes.js";
import resumeRouter from "./routes/resumeRoutes.js";
import aiRouter from "./routes/aiRoutes.js";
import documentRouter from './routes/documentRoutes.js';
import optimizerRouter from './routes/optimizerRoutes.js';
import matchingRouter from './routes/matchingRoutes.js';
import profileRouter from './routes/profileRoutes.js';
import jobRouter from "./routes/jobRoutes.js";
import { errorHandler, notFound } from "./middleware/errorMiddleware.js";
import { generalLimiter, authLimiter, aiLimiter } from "./middleware/rateLimitMiddleware.js";

const app = express();

// ✅ Trust Vercel's proxy (required for express-rate-limit on Vercel)
if (hosted) app.set('trust proxy', 1);

// ✅ Security headers
app.use(helmet());

// ✅ Request logging
if (!isTest) app.use(morgan(':method :status :response-time ms'));

// ✅ CORS
const origin = isLocal ? 'http://127.0.0.1:5173' : process.env.CLIENT_ORIGIN;
app.use(cors({ origin: origin || false }));

// ✅ Body parser
app.use(express.json({ limit: '10mb' }));

// ✅ General rate limit on all routes
app.use(generalLimiter);

// Mongoose shares its connection pool across requests.
app.use(async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
    }
    next();
  } catch {
    return res.status(503).json({ message: 'Database unavailable' });
  }
});

// ✅ Routes with specific rate limits
app.get("/", (req, res) => res.json({
  message: "AI Resume Builder API is live! 🚀",
  version: "2.0.0",
  features: [
    "Resume Builder",
    "Cover Letter Generator",
    "ATS Scorer",
    "AI Template Generator",
    "Interview Prep",
    "Bullet Suggestions",
    "LinkedIn Import",
    "Job Tracker"
  ]
}));

app.use(['/api/users/register', '/api/users/login'], authLimiter);
app.use('/api/users', userRouter);
app.use("/api/resumes", resumeRouter);
app.use('/api/ai', protect, aiLimiter, (req, res, next) => {
  if (providersDisabled) return res.status(503).json({ message: 'AI provider disabled' });
  next();
}, aiRouter);
app.use("/api/jobs", jobRouter);
app.use('/api/profile', protect, profileRouter);
app.use('/api/documents', protect, documentRouter);
app.use('/api/optimizer', protect, optimizerRouter);
app.use('/api/matching', protect, matchingRouter);

// ✅ 404 handler
app.use(notFound);

// ✅ Global error handler (must be last!)
app.use(errorHandler);

if (!isTest && !hosted) {
  const port = Number(process.env.PORT ?? 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer from 1 to 65535');
  }
  app.listen(port, isLocal ? '127.0.0.1' : '0.0.0.0', () => {
    console.log('ResumeCraft listening on port', port);
  });
}

export default app;
