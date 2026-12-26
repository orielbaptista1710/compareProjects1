// routes/deviceRoutes.js
//
// /api/devices, no login. The routes that link a device to an account are
// /api/customers/devices and /api/auth/devices.
import express from 'express';
import { deviceLimiter } from '../middleware/rateLimiters.js';
import { getDeviceMessages, openBroadcast, registerDevice, removeDevice } from '../controllers/deviceController.js';

const router = express.Router();

router.post('/', deviceLimiter, registerDevice());
router.delete('/', deviceLimiter, removeDevice);
router.post('/messages', deviceLimiter, getDeviceMessages);
router.post('/opened/:broadcastId/:deviceId', deviceLimiter, openBroadcast);

export default router;
