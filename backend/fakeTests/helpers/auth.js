// backend/fakeTests/helpers/auth.js
//
// Auth headers that match how this API really authenticates:
//  - developers/admins: self-issued JWT. `protect` reads the `token` cookie
//    (or a Bearer header). We return a Cookie header, the same thing the
//    browser sends after /api/auth/login.
//  - customers: a Firebase ID token in `Authorization: Bearer`. protectCustomer
//    calls firebase-admin's verifyIdToken, which a test must mock (see
//    loginAsCustomer). There is no real Firebase in tests.
import { signToken } from "./fixtures.js";

// Returns { Cookie: "token=<jwt>" }. Use: request(app).get(url).set(await loginAsDeveloper(dev))
export function loginAsDeveloper(user) {
  return { Cookie: `token=${signToken(user)}` };
}

// Same shape for an admin account (a User with role "admin").
export const loginAsAdmin = loginAsDeveloper;

// `verifyIdToken` is the vi.fn() the test used in
//   vi.mock("../config/firebaseAdmin.js", () => ({ default: { auth: () => ({ verifyIdToken }) } }))
// We make it accept the fake token and report this customer's uid. Each call
// ADDS a customer: logging in customer A then customer B keeps both tokens
// valid, which cross-user (ownership) tests need.
const knownTokens = new WeakMap(); // verifyIdToken mock -> Map(token -> decoded)

export function loginAsCustomer(customer, verifyIdToken, { emailVerified = true } = {}) {
  const token = `test-firebase-token-${customer.firebaseUid}`;
  let tokens = knownTokens.get(verifyIdToken);
  if (!tokens) {
    tokens = new Map();
    knownTokens.set(verifyIdToken, tokens);
  }
  // Re-attached every call so a mockReset() between tests can't unhook the list.
  verifyIdToken.mockImplementation(async (t) => {
    const decoded = tokens.get(t);
    if (!decoded) throw Object.assign(new Error("bad token"), { code: "auth/argument-error" });
    return decoded;
  });
  tokens.set(token, { uid: customer.firebaseUid, email_verified: emailVerified });
  return { Authorization: `Bearer ${token}` };
}
