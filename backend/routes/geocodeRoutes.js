//backend/routes/geocodeRoutes.js
import express from 'express';
import { reverseGeocode } from '../controllers/geocodeController.js';
import { geocodeLimiter } from '../middleware/rateLimiters.js';

const router = express.Router();
router.get('/reverse', geocodeLimiter, reverseGeocode);

export default router;
