// middleware/requireFirebaseUser.js
import Customer from '../models/Customer.js';
import customerAdminFire from '../config/firebaseAdmin.js';
import logger from '../utils/logger.js';
import { safeErrorMeta } from '../utils/safeError.js';

// A signed-in Firebase user, with or without a customer profile. For the app's
// enquiry route only: a buyer who signed in with a phone code has no profile yet,
// and creating one here would stop them ever signing up as an agent. Anything
// that belongs to an account uses protectCustomer.
const requireFirebaseUser = async (req, res, next) => {
  const token = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.split(' ')[1]
    : null;
  if (!token) return res.status(401).json({ message: 'No token' });

  let decoded;
  try {
    decoded = await customerAdminFire.auth().verifyIdToken(token);
  } catch (err) {
    logger.warn('Customer token rejected', { code: err.code });
    return res.status(401).json({ message: 'Invalid token' });
  }

  try {
    const suspended = await Customer.exists({ firebaseUid: decoded.uid, isActive: false });
    if (suspended) {
      return res.status(403).json({ message: 'Your account has been suspended. Contact support.' });
    }
    next();
  } catch (err) {
    logger.error('requireFirebaseUser error', safeErrorMeta(err));
    res.status(500).json({ message: 'Server error' });
  }
};

export default requireFirebaseUser;
