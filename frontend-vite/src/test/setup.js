// frontend-vite/src/test/setup.js

import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "./msw/server.js";

// Mock the network with MSW. "warn" (not "error") on purpose: many older tests
// mock axios directly and never reach the network; a stray unmocked request
// should be visible without failing them. Tighten to "error" once those move
// to MSW.
beforeAll(() => server.listen({ onUnhandledRequest: "warn" }));
afterAll(() => server.close());

// Clean up React components after every test.
//
// This prevents one test from leaving rendered DOM elements behind
// and accidentally affecting another test.
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
