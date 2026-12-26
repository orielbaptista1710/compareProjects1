import './config/env.js'; // must stay first: loads .env and validates it before any module reads process.env

import mongoose from "mongoose";
import express from 'express';
import { inspect } from 'node:util';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import logger from './utils/logger.js';
import requestLogger from './middleware/requestLogger.js';
import originCheck from './middleware/originCheck.js';
import { createShutdown } from './utils/gracefulShutdown.js';
import { safeErrorMeta } from './utils/safeError.js';

import errorHandler from './middleware/errorMiddleware.js';

import customerRoutes from './routes/customerRoutes.js';
import customerListingRoutes from './routes/customerListingRoutes.js';
import authRoutes from './routes/authRoutes.js';
import propertyRoutes from './routes/propertyRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import customerActivityRoutes from './routes/customerActivityRoutes.js';
import discoverRoutes from './routes/discoverRoutes.js';

import leadRoutes from './routes/leadRoutes.js';
import deviceRoutes from './routes/deviceRoutes.js';
import healthRoutes from './routes/healthRoutes.js';
import localMediaRoutes from './routes/localMediaRoutes.js';
import { isLocalMediaEnabled } from './services/mediaStorage.js';
import { resumeBroadcasts } from './services/broadcastService.js';
import { runDueBroadcasts } from './services/broadcastSchedule.js';

import newsRoutes from "./routes/newsRoutes.js";
import locationRoutes from "./routes/locationRoutes.js";
import geocodeRoutes from "./routes/geocodeRoutes.js";
import priceTrendRoutes from "./routes/priceTrendRoutes.js";
import passwordResetRequestRoutes from './routes/passwordResetRequestRoutes.js';

import prisma from "./config/prisma.js";

const app = express();

app.set('trust proxy', 1);  // the the api differnce

// Security headers (HSTS, nosniff, frameguard, etc.). JSON-only API, so helmet's
// default CSP is harmless; CORP is relaxed so the SPA on its own origin can read responses.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
// Comma-separated list, e.g. "http://localhost:5173,http://localhost:5174"
const allowedOrigins = (process.env.REACT_APP_FRONTEND_URL || 'http://localhost:5173,http://localhost:5174')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(cors({
  origin: allowedOrigins,
  credentials: true
}));
app.use(originCheck(allowedOrigins));  // CSRF: refuse cross-site writes (SEC-06)

app.use(express.json());
app.use(cookieParser());
app.use(requestLogger);

// /api/health = Render's health check (Mongo only); /api/health/deep = uptime monitor (Mongo + Postgres)
app.use('/api/health', healthRoutes);

// Routes
// Owner/agent posting, behind a flag until the role migration has run and
// the customer "My listings" UI is ready (see backend/.env.example).
if (process.env.ENABLE_CUSTOMER_LISTINGS === 'true') {
  app.use('/api/customers/listings', customerListingRoutes);
}
app.use('/api/customers', customerRoutes); 
app.use('/api/auth', authRoutes);          
app.use('/api/properties', propertyRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/customerActivity', customerActivityRoutes);
app.use('/api/discover', discoverRoutes);  //have to fix this 

app.use('/api/leads', leadRoutes);
app.use('/api/devices', deviceRoutes);

// Listing photos kept on this computer; never on in production
if (isLocalMediaEnabled()) app.use('/api/local-media', localMediaRoutes);

app.use('/api/news', newsRoutes);
app.use("/api/locations", locationRoutes);
app.use("/api/geocode", geocodeRoutes);
app.use("/api/price-trends", priceTrendRoutes);
app.use('/api/password-reset-requests', passwordResetRequestRoutes); // developer/admin "forgot password" popup


// TEST ROUTES

// app.get("/test-error", (req, res) => {
//   throw new Error("Test error triggered");
// });

// app.get("/test-requestid", (req, res) => {

//   logger.info("Inside controller", {
//     requestId: req.requestId
//   });

//   res.json({ requestId: req.requestId });

// });

// app.get("/test-slow", async (req, res) => {

//   await new Promise(resolve => setTimeout(resolve, 3000));

//   res.json({ message: "Slow response finished" });

// });


// app.get("/test-log", (req, res) => {

//   logger.info("Test log triggered", {
//     requestId: req.requestId
//   });

//   res.json({ message: "log created" });

// });

// app.get('/', (req, res) => {
//   res.json({ message: "API is running 🚀" });
// });


app.use(errorHandler);

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    logger.info("Main DB connected ✅");
    return conn;
  } catch (error) {
    logger.error("MongoDB error ❌", safeErrorMeta(error));
    process.exit(1);
  }
};

const connectPrisma = async () => {
  try {
    await prisma.$connect();
    logger.info("Postgres (Prisma) connected ✅");
  } catch (error) {
    logger.error("Postgres (Prisma) error ❌", error.message);
    process.exit(1);
  }
};

let server; // set once app.listen runs; graceful shutdown waits on it

const startServer = async () => {
  try {
    await connectDB();        // Main DB (comparedb)
    logger.info("General MongoDB database selected", {
    dbName: mongoose.connection.name
    });

    await connectPrisma();    // Postgres (leads, via Prisma)

    server = app.listen(process.env.PORT, () => {
      logger.info(`Server running on port ${process.env.PORT}`);
    });

    // Not awaited: the site doesn't wait for it
    resumeBroadcasts().catch((err) => logger.error("Resuming broadcasts failed", safeErrorMeta(err)));
    runDueBroadcasts();

  } catch (error) {
    logger.error("Server startup failed ❌", safeErrorMeta(error));
    process.exit(1);
  }
};

startServer();

// In-flight requests finish before the databases close (see utils/gracefulShutdown.js).
const shutdown = createShutdown({
  getServer: () => server,
  closeResources: async () => {
    await prisma.$disconnect();
    await mongoose.connection.close();
  },
});

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// A bug that escapes every try/catch: log it through the logger (not a raw
// stack on stderr), then restart cleanly. Render restarts the process; the
// app's state after an unexpected error can't be trusted.
process.on("unhandledRejection", (reason) => {
  // Rejections aren't always Errors (Promise.reject('timeout')); inspect keeps them readable
  const meta = reason instanceof Error ? safeErrorMeta(reason) : { reason: inspect(reason, { depth: 2 }) };
  logger.error("Unhandled promise rejection ❌", meta);
  shutdown("unhandledRejection", 1);
});
process.on("uncaughtException", (error) => {
  logger.error("Uncaught exception ❌", safeErrorMeta(error));
  shutdown("uncaughtException", 1);
});
