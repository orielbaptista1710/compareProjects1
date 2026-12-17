// Proves the frontend harness: jsdom + Testing Library render, and MSW answers
// a real axios call (including a per-test override). Not a feature test.
import { describe, it, expect } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import axios from "axios";
import { useEffect, useState } from "react";
import { server } from "./msw/server.js";

function Health() {
  const [status, setStatus] = useState("loading");
  useEffect(() => {
    axios
      .get("/api/health")
      .then((r) => setStatus(r.data.status))
      .catch(() => setStatus("down"));
  }, []);
  return <p>API: {status}</p>;
}

describe("frontend harness", () => {
  it("renders a component fed by the default MSW handler", async () => {
    render(<Health />);
    expect(await screen.findByText("API: ok")).toBeInTheDocument();
  });

  it("lets a test override a handler", async () => {
    server.use(http.get("*/api/health", () => HttpResponse.json({}, { status: 500 })));
    render(<Health />);
    await waitFor(() => expect(screen.getByText("API: down")).toBeInTheDocument());
  });
});
