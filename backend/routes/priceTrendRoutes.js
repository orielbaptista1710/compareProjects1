// routes/priceTrendRoutes.js
import express from "express";
import { getPriceTrends } from "../controllers/priceTrendController.js";
import { readLimiter } from "../middleware/rateLimiters.js";

const router = express.Router();

// Median price per sq ft by city and year, for the Home "Price trends" chart.
router.get("/", readLimiter, getPriceTrends);

export default router;
