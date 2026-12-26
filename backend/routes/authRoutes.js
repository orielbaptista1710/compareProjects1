//routes/authRoutes.js
import express from 'express';
const router = express.Router();

import { authLimiter, deviceLimiter, loginUsernameLimiter, notificationLimiter, publicLimiter } from '../middleware/rateLimiters.js';
import { login, logout, getMe } from '../controllers/authController.js';
import protect from '../middleware/protect.js';
import notificationRoutes from './notificationRoutes.js';
import { registerDevice } from '../controllers/deviceController.js';
import { OWNER_MODEL } from '../constants/roles.js';

router.get("/me", publicLimiter, protect, getMe);
router.post("/login", authLimiter, loginUsernameLimiter, login);
router.post("/logout", publicLimiter, logout);

const recipientOf = (req) => ({
  recipientId: req.user._id,
  recipientModel: OWNER_MODEL.USER,
});
router.use("/notifications", notificationLimiter, protect, notificationRoutes(recipientOf));
router.post("/devices", deviceLimiter, protect, registerDevice(recipientOf));

export default router;
