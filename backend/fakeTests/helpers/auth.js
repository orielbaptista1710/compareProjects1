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
// We make it accept the fake token and report this customer's uid.
export function loginAsCustomer(customer, verifyIdToken, { emailVerified = true } = {}) {
  const token = `test-firebase-token-${customer.firebaseUid}`;
  verifyIdToken.mockImplementation(async (t) => {
    if (t !== token) throw Object.assign(new Error("bad token"), { code: "auth/argument-error" });
    return { uid: customer.firebaseUid, email_verified: emailVerified };
  });
  return { Authorization: `Bearer ${token}` };
}
