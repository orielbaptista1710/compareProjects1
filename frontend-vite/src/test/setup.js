// frontend-vite/src/test/setup.js

import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "./msw/server.js";

// Mock the network with MSW. An unmocked request is an error, not a quiet
// warning: it would otherwise hit the real network and pass or fail by chance.
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());

// Clean up React components after every test.
//
// This prevents one test from leaving rendered DOM elements behind
// and accidentally affecting another test.
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
