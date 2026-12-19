//routes/customerActivityRoutes.js
import express from 'express';
import mongoose from 'mongoose';
const router = express.Router();

import protectCustomer from '../middleware/protectCustomer.js';
import Customer from '../models/Customer.js';
import Property from '../models/Property.js';
import { customerActionLimiter } from '../middleware/rateLimiters.js';
import logger from '../utils/logger.js';
import { safeErrorMeta } from '../utils/safeError.js';
import { withoutExactSpotForIndividuals } from '../constants/propertyProjections.js';

router.use(customerActionLimiter);

// developerName + listedBy: the card says "Contact Builder/Owner/Agent".
const PROPERTY_CARD_FIELDS = 'title price coverImage locality city propertyType bhk developerName listedBy';
// Everything the /compare page tabs and frontend compareScoring.js read. Safe to be
// wide: the compare list is capped at 4 docs, fetched by _id.
const COMPARE_PROPERTY_FIELDS = [
  'title developerName listedBy featured coverImage galleryImages',
  'price emiStarts propertyType propertyGroup bhk area',
  'possessionStatus reraApproved reraNumber reraDate',
  'amenities facilities security',
  'bathrooms balconies parkings floor totalFloors wing tower phase',
  'furnishing facing ageOfProperty unitsAvailable',
  'state city locality pincode address landmarks mapLink showExactLocation',
  'metadata.analytics.popularityScore',
].join(' ');
const DEFAULT_HEART_PAGE_SIZE = 20;
const MAX_HEART_PAGE_SIZE = 50; // don't trust the client's ?heartLimit either

// Re-orders a $in query's results (Mongo doesn't preserve $in order) to match
// the customer's original array order, dropping any id that no longer
// resolves to a document (e.g. deleted properties).
function reorderByIds(ids, docs) {
  const byId = new Map(docs.map((doc) => [String(doc._id), doc]));
  return ids.map((id) => byId.get(String(id))).filter(Boolean);
}

router.get('/my-activity', protectCustomer, async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.heartPage, 10) || 1, 1);
    const limit = Math.min(
      Math.max(parseInt(req.query.heartLimit, 10) || DEFAULT_HEART_PAGE_SIZE, 1),
      MAX_HEART_PAGE_SIZE
    );

    // heartProperties/compareProperties on the customer doc are just ids —
    // reading them unpopulated is cheap and gives us the total count and the
    // page slice without ever fetching more Property docs than one page needs.
    const customer = await Customer.findById(req.customer._id)
      .select('heartProperties compareProperties')
      .lean();

    const allHeartIds = customer.heartProperties.map(String);
    const start = (page - 1) * limit;

    // Only live listings: a saved listing that was later rejected, or hidden by
    // an agent suspension, drops out. Find the live ids first (ids only, at most
    // MAX_HEART_PROPERTIES) and page over those, so pages stay full and
    // total/hasMore don't count listings the customer can't see.
    const [liveHearts, compareDocs] = await Promise.all([
      Property.find({ _id: { $in: customer.heartProperties }, status: 'approved' }).select('_id').lean(),
      Property.find({ _id: { $in: customer.compareProperties }, status: 'approved' })
        .select(COMPARE_PROPERTY_FIELDS)
        .lean(),
    ]);
    const liveIds = new Set(liveHearts.map((doc) => String(doc._id)));
    const liveHeartIds = customer.heartProperties.filter((id) => liveIds.has(String(id)));
    // const heartPageIds = liveHeartIds; // TEMP: break pagination to verify the test catches it
    const heartPageIds = liveHeartIds.slice(start, start + limit);

    const heartDocs = await Property.find({ _id: { $in: heartPageIds } }).select(PROPERTY_CARD_FIELDS).lean();

    res.json({
      success: true,
      // Full, unpopulated id list — cheap, and used app-wide (e.g. the heart
      // icon on any property card) to know "is this property saved?" without
      // depending on which page of the Shortlist tab happens to be loaded.
      heartedIds: allHeartIds,
      // Only this page, fully populated — what the Shortlist tab renders.
      heartProperties: reorderByIds(heartPageIds, heartDocs),
      heartPagination: {
        page,
        limit,
        total: liveHeartIds.length,
        hasMore: start + limit < liveHeartIds.length,
      },
      compareProperties: reorderByIds(customer.compareProperties, compareDocs).map(withoutExactSpotForIndividuals),
    });
  } catch (err) {
    logger.error('My activity error', safeErrorMeta(err));
    res.status(500).json({ message: 'Server error' });
  }
});

// Generous wishlist cap — stops a scripted/abusive client from growing a
// customer document unbounded (heartProperties, unlike compareProperties,
// previously had no limit at all).
const MAX_HEART_PROPERTIES = 200;

// Toggle save property- favorite
router.post('/toggle-heart/:propertyId', protectCustomer, async (req, res) => {
  try {
    const { propertyId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(propertyId)) {
      return res.status(400).json({ message: 'Invalid property ID' });
    }

    // Check if already hearted using the ID from middleware
    const existing = await Customer.findOne({
      _id: req.customer._id,
      heartProperties: propertyId,
    });
 
    const update = existing
      ? { $pull: { heartProperties: propertyId } }
      : { $addToSet: { heartProperties: propertyId } };  // $addToSet prevents duplicates

    const updated = await Customer.findOneAndUpdate(
      {
        _id: req.customer._id,
        // Only enforced on the add path. Checked atomically in the same
        // query (rather than a separate read-then-write) so two concurrent
        // adds can't both slip past a plain length check.
        ...(existing ? {} : { $expr: { $lt: [{ $size: '$heartProperties' }, MAX_HEART_PROPERTIES] } }),
      },
      update,
      { new: true }
    ).select('heartProperties');

    if (!updated) {
      if (!existing) {
        return res.status(400).json({ message: `You can only save up to ${MAX_HEART_PROPERTIES} properties.` });
      }
      return res.status(404).json({ message: 'Customer not found' });
    }

    res.json({
      success: true,
      isHearted: !existing,
      // Just ids, not populated — this fires on every heart-click anywhere in
      // the app, and all a caller needs is to update its "is this hearted?"
      // state, not a full property payload. The Shortlist tab gets full
      // property data from GET /my-activity instead.
      heartedIds: updated.heartProperties.map(String),
    });

  } catch (err) {
    logger.error('Toggle heart error', safeErrorMeta(err));
    res.status(500).json({ message: 'Server error' });
  }
});


// Toggle save property- compare
// router.post('/toggle-compare/:propertyId', protectCustomer, async (req, res) => {
router.put('/compare', protectCustomer, async (req, res) => {
  try {
    const { propertyIds } = req.body;

    if (!Array.isArray(propertyIds)) {
      return res.status(400).json({ message: 'propertyIds must be an array' });
    }

    const validIds = propertyIds
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .slice(0, 4); // hard cap server-side, don't trust the client

    const updated = await Customer.findByIdAndUpdate(
      req.customer._id,
      { compareProperties: validIds }, // <-- matches schema field name
      { new: true, runValidators: true }
    ).populate({
      path: 'compareProperties',
      select: COMPARE_PROPERTY_FIELDS,
      // Never return pending/rejected/hidden listings, even for guessed ids.
      match: { status: 'approved' },
    });

    res.json({
      success: true,
      // populate leaves null where match didn't pass. toJSON() is what
      // res.json would call anyway; the redaction needs a plain object.
      compareProperties: updated.compareProperties
        .filter(Boolean)
        .map((doc) => withoutExactSpotForIndividuals(doc.toJSON())),
    });
  } catch (err) {
    logger.error('Compare sync error', safeErrorMeta(err));
    res.status(500).json({ message: 'Server error' });
  }
});



export default router;
