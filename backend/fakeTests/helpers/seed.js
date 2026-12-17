// backend/fakeTests/helpers/seed.js
//
// The standard cast for integration tests: one customer, one admin, two
// developers, and one listing owned by each developer. Call after startTestDb()
// and (because clearTestDb runs afterEach) inside beforeEach.
import { createUser, createAdminUser, createCustomer, createProperty } from "./fixtures.js";

export async function seedBasics() {
  const customer = await createCustomer();
  const admin = await createAdminUser();
  const developerA = await createUser({ role: "developer" });
  const developerB = await createUser({ role: "developer" });
  const propertyA = await createProperty({ userId: developerA._id, status: "approved" });
  const propertyB = await createProperty({ userId: developerB._id, status: "approved" });
  return { customer, admin, developerA, developerB, propertyA, propertyB };
}
