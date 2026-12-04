import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../../../../api/api", () => ({ default: { get: vi.fn() } }));

import API from "../../../../../api/api";
import EnquiriesTab from "../EnquiriesTab";

const enquiry = (over = {}) => ({
  id: "e1",
  buyerName: "Asha Rao",
  buyerPhone: "+919876543210",
  buyerEmail: "asha@example.com",
  message: "Is this still available?",
  loanInterest: false,
  propertyId: "64b7f0c2a1b2c3d4e5f60001",
  propertyTitle: "2 BHK in Andheri",
  createdAt: "2026-12-01T10:00:00.000Z",
  ...over,
});

const renderTab = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <EnquiriesTab />
    </QueryClientProvider>
  );
};

beforeEach(() => {
  API.get.mockReset();
});

describe("EnquiriesTab", () => {
  it("asks the customer endpoint for the first page and shows the buyer's details", async () => {
    API.get.mockResolvedValue({ data: { enquiries: [enquiry()], total: 1, page: 1, limit: 20 } });
    renderTab();

    expect(screen.getByRole("status")).toHaveTextContent("Loading enquiries");
    expect(await screen.findByText("Asha Rao")).toBeInTheDocument();

    expect(API.get).toHaveBeenCalledWith("/api/customers/enquiries", { params: { page: 1, limit: 20 } });
    expect(screen.getByText("2 BHK in Andheri")).toBeInTheDocument();
    expect(screen.getByText("Is this still available?")).toBeInTheDocument();
    expect(screen.getByText("AR")).toBeInTheDocument(); // avatar initials
    expect(screen.getByText(/^1 enquiry · /)).toBeInTheDocument();
    expect(screen.queryByText(/home loan/i)).not.toBeInTheDocument();
    // one page only: no pager
    expect(screen.queryByRole("navigation", { name: /enquiries pages/i })).not.toBeInTheDocument();
  });

  it("offers Call and Email actions, keeping only safe characters in the links", async () => {
    API.get.mockResolvedValue({
      data: {
        enquiries: [enquiry({ buyerPhone: "+91 98765-43210\"><x", buyerEmail: "a+b@example.com" })],
        total: 1,
      },
    });
    renderTab();
    await screen.findByText("Asha Rao");

    expect(screen.getByRole("link", { name: "Call Asha Rao" })).toHaveAttribute("href", "tel:+919876543210");
    expect(screen.getByRole("link", { name: "Email Asha Rao" })).toHaveAttribute(
      "href",
      "mailto:a%2Bb%40example.com"
    );
  });

  it("shows no action for a contact detail the buyer didn't give", async () => {
    API.get.mockResolvedValue({ data: { enquiries: [enquiry({ buyerEmail: null })], total: 1 } });
    renderTab();
    await screen.findByText("Asha Rao");

    expect(screen.getByRole("link", { name: "Call Asha Rao" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Email/ })).not.toBeInTheDocument();
  });

  it("shows buyer-typed text as plain text, never as HTML", async () => {
    API.get.mockResolvedValue({
      data: { enquiries: [enquiry({ message: "<img src=x onerror=alert(1)>" })], total: 1 },
    });
    const { container } = renderTab();

    expect(await screen.findByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("mentions a loan interest and falls back to 'Buyer' when there is no name", async () => {
    API.get.mockResolvedValue({
      data: { enquiries: [enquiry({ buyerName: null, loanInterest: true })], total: 1 },
    });
    renderTab();

    // "Buyer" is also a column title, so look at the name line itself
    expect(await screen.findByText("Buyer", { selector: ".eq-buyer__name" })).toBeInTheDocument();
    expect(screen.getByText("?")).toBeInTheDocument(); // avatar with no name
    expect(screen.getByText(/home loan/i)).toBeInTheDocument();
  });

  it("shows an empty state when there are no enquiries", async () => {
    API.get.mockResolvedValue({ data: { enquiries: [], total: 0 } });
    renderTab();

    expect(await screen.findByText("No enquiries yet")).toBeInTheDocument();
  });

  it("shows an error with a retry that refetches", async () => {
    API.get.mockRejectedValueOnce(new Error("boom"));
    renderTab();

    expect(await screen.findByRole("alert")).toHaveTextContent("couldn't load");

    API.get.mockResolvedValue({ data: { enquiries: [enquiry()], total: 1 } });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Asha Rao")).toBeInTheDocument();
  });

  it("pages through results with Previous and Next", async () => {
    API.get.mockImplementation(async (_url, { params }) => ({
      data: {
        enquiries: [enquiry({ id: `p${params.page}`, buyerName: `Buyer on page ${params.page}` })],
        total: 45, // 3 pages of 20
      },
    }));
    renderTab();

    expect(await screen.findByText("Buyer on page 1")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Buyer on page 2")).toBeInTheDocument();
    expect(API.get).toHaveBeenLastCalledWith("/api/customers/enquiries", { params: { page: 2, limit: 20 } });

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Buyer on page 3");
    await waitFor(() => expect(screen.getByRole("button", { name: "Next" })).toBeDisabled());
  });

  it("is a labelled table: screen readers get the column titles and rows", async () => {
    API.get.mockResolvedValue({ data: { enquiries: [enquiry(), enquiry({ id: "e2" })], total: 2 } });
    renderTab();

    const table = await screen.findByRole("table", { name: "Enquiries" });
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Buyer",
      "Listing and message",
      "Contact",
    ]);
    // the header row plus one row per enquiry
    expect(table.querySelectorAll('[role="row"]')).toHaveLength(3);
    expect(screen.getAllByRole("cell")).toHaveLength(6);
  });

  it("steps back to the last real page when the total shrinks while on a later page", async () => {
    // 45 enquiries (3 pages) until page 3 is asked for; by then 5 are gone, so
    // the server says 40 (2 pages), for page 3 (empty) and for every call after.
    let shrunk = false;
    API.get.mockImplementation(async (_url, { params }) => {
      if (params.page === 3) shrunk = true;
      const total = shrunk ? 40 : 45;
      if (params.page === 3) return { data: { enquiries: [], total } };
      return {
        data: { enquiries: [enquiry({ id: `p${params.page}`, buyerName: `Buyer on page ${params.page}` })], total },
      };
    });
    renderTab();

    await screen.findByText("Buyer on page 1");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Buyer on page 2");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    // not a blank board: it lands back on page 2 of 2
    expect(await screen.findByText("Page 2 of 2")).toBeInTheDocument();
    expect(await screen.findByText("Buyer on page 2")).toBeInTheDocument();
    expect(screen.queryByText("Page 3 of 2")).not.toBeInTheDocument();
  });
});
