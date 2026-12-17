// backend/fakeTests/ownerFilter.test.js
// Pure unit tests for the two pieces every developer listing query relies on:
// ownerFilter (the IDOR guard inside each Mongo query) and isDeveloper.
import { describe, it, expect, vi } from "vitest";
import mongoose from "mongoose";
import { ownerFilter, developerListingOwner } from "../middleware/listingOwner.js";
import isDeveloper from "../middleware/isDeveloper.js";

const id = new mongoose.Types.ObjectId();

describe("ownerFilter", () => {
  it("a developer (User) also matches legacy listings saved without ownerModel", () => {
    expect(ownerFilter({ id, model: "User" })).toEqual({ userId: id, ownerModel: { $in: ["User", null] } });
  });

  it("a customer matches only ownerModel 'Customer', so a shared ObjectId never crosses account types", () => {
    expect(ownerFilter({ id, model: "Customer" })).toEqual({ userId: id, ownerModel: "Customer" });
  });

  it("always carries userId, so no caller can build an owner-less filter", () => {
    expect(ownerFilter({ id, model: "User" })).toHaveProperty("userId", id);
  });
});

describe("developerListingOwner", () => {
  it("takes the owner only from req.user, never from the body", () => {
    const req = { user: { _id: id }, body: { userId: "forged", ownerModel: "Customer", listedBy: "agent" } };
    const next = vi.fn();
    developerListingOwner(req, {}, next);
    expect(req.listingOwner).toEqual({ id, model: "User", listedBy: "developer" });
    expect(next).toHaveBeenCalledOnce();
  });
});

describe("isDeveloper", () => {
  const run = (user) => {
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    const next = vi.fn();
    isDeveloper({ user }, res, next);
    return { res, next };
  };

  it.each(["developer", "user"])("lets role '%s' through", (role) => {
    expect(run({ role }).next).toHaveBeenCalledOnce();
  });

  it.each([["admin"], [undefined], [""], ["Developer"]])("403s role %s", (role) => {
    const { res, next } = run({ role });
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ message: "Developer access required" });
  });

  it("403s when there is no req.user at all", () => {
    expect(run(undefined).res.status).toHaveBeenCalledWith(403);
  });
});
