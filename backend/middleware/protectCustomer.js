//backend/middleware/protectCustomer.js
import Customer from '../models/Customer.js';
import customerAdminFire from '../config/firebaseAdmin.js';
import logger from '../utils/logger.js';
import { safeErrorMeta } from '../utils/safeError.js';

const protectCustomer = async (req, res, next) => {
  try {
    // Only "Bearer <token>", the same rule as middleware/protect.js.
    const token = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.split(" ")[1]
      : null;

    if (!token) {
      return res.status(401).json({ message: "No token" });
    }

    // Only a Firebase rejection is a 401. Expired tokens are routine, so log
    // the code only, not the full error and stack.
    let decoded;
    try {
      decoded = await customerAdminFire.auth().verifyIdToken(token);
    } catch (err) {
      logger.warn("Customer token rejected", { code: err.code });
      return res.status(401).json({ message: "Invalid token" });
    }

    const customer = await Customer.findOne({ firebaseUid: decoded.uid });

    if (!customer) {
      return res.status(401).json({ message: "Customer not found" });
    }

    // `=== false` so documents created before isActive existed stay active.
    if (customer.isActive === false) {
      return res.status(403).json({ message: "Your account has been suspended. Contact support." });
    }

    // Firebase marks the account verified the moment the user clicks the
    // emailed link, but that only lives on Firebase's servers until we copy
    // it over. Sync it here (not just at login) so the badge flips on the
    // very next request instead of requiring a logout/login. Only write on
    // the false -> true transition, so this isn't a DB write on every request.
    // updateOne, not save(): save() re-validates the whole document, so an old
    // record that breaks a newer rule (e.g. phone format) would 500 every request.
    if (decoded.email_verified === true && !customer.emailVerified) {
      await Customer.updateOne({ _id: customer._id }, { $set: { emailVerified: true } });
      customer.emailVerified = true;
    }

    req.customer = customer;
    // The number they sign in with by OTP, when they do. Only Firebase can change it.
    req.signInPhone = decoded.phone_number ?? null;
    next();
  } catch (err) {
    // The token was valid but the DB lookup failed: a server problem, not a
    // login problem, so don't tell the client its token is bad.
    logger.error("protectCustomer error", safeErrorMeta(err));
    res.status(500).json({ message: "Server error" });
  }
};


export default protectCustomer;
