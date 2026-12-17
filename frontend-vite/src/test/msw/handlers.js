// frontend-vite/src/test/msw/handlers.js
//
// Default API responses for tests. A test overrides one with server.use(...)
// (reset automatically after each test). Paths start with "*" so they match
// whatever VITE_API_BASE_URL is (empty in tests, so axios hits the jsdom origin).
import { http, HttpResponse } from "msw";

export const handlers = [
  http.get("*/api/health", () => HttpResponse.json({ status: "ok" })),
  http.get("*/api/properties", () =>
    HttpResponse.json({ properties: [], total: 0, page: 1, totalPages: 0 })
  ),
  http.get("*/api/auth/me", () =>
    HttpResponse.json({ message: "Not authorised — no token provided." }, { status: 401 })
  ),
];
