import { describe, it, expect, vi, beforeEach } from "vitest";

const flag = vi.hoisted(() => ({ on: true }));
vi.mock("../../config/features", () => ({
  get CUSTOMER_LISTINGS_ENABLED() {
    return flag.on;
  },
}));

import { postPropertyPath } from "../postPropertyPath";

const customer = { agent: { status: "none" } };
const agent = { agent: { status: "pending" } };
const FORM = "/customer-profile?tab=post";

describe("postPropertyPath", () => {
  beforeEach(() => {
    flag.on = true;
  });

  it.each([
    ["signed out", null, undefined, "/post-property"],
    ["customer", customer, undefined, FORM],
    ["customer without agent data", {}, undefined, FORM],
    ["agent", agent, undefined, FORM],
    ["agent, agent link", agent, "agent", FORM],
    ["customer, agent link", customer, "agent", "/post-property?role=agent"],
  ])("%s", (_name, user, role, path) => {
    expect(postPropertyPath(user, role)).toBe(path);
  });

  it("keeps signed-in users on /post-property while posting is off", () => {
    flag.on = false;
    expect(postPropertyPath(customer)).toBe("/post-property");
    expect(postPropertyPath(agent, "agent")).toBe("/post-property?role=agent");
  });
});
