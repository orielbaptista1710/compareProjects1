// routes/discoverRoutes.js
import express from "express";
const router = express.Router();

import { getDiscover, getListingStages } from "../controllers/discoverController.js";
import { readLimiter } from "../middleware/rateLimiters.js";

/*
Endpoint:
GET /api/discover/localities

Used by the footer's "Popular searches". Returns, per category
(residential/commercial/retail/industrial/plot), up to 20
{ label, params } links built from approved listings. ?city= keeps only that
city's links (all of India when it has none).
*/
router.get("/localities", readLimiter, getDiscover);

// Approved sale listings per city and stage, for the Home "Listings by stage" card.
router.get("/stages", readLimiter, getListingStages);

export default router; 