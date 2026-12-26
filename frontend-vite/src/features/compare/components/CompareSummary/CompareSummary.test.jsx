import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import CompareSummary from "./CompareSummary";


const mockProperties = [
  {
    _id: "1",
    title: "Skyline Heights",

    city: "Mumbai",

    price: 10000000,

    area: {
      value: 1000,
      unit: "sqft",
    },

    amenities: [
      "Gym",
      "Swimming Pool",
    ],

    facilities: [],
    security: [],

    possessionStatus: "Ready to Move",

    reraApproved: true,
    reraNumber: "P51800012345",

    metadata: {
      analytics: {
        popularityScore: 90,
      },
    },
  },

  {
    _id: "2",
    title: "Green Valley",

    city: "Mumbai",

    price: 15000000,

    area: {
      value: 1500,
      unit: "sqft",
    },

    amenities: [
      "Gym",
    ],

    facilities: [],
    security: [],

    possessionStatus:
      "Under Construction",

    reraApproved: false,

    metadata: {
      analytics: {
        popularityScore: 50,
      },
    },
  },
];


describe("CompareSummary", () => {
  it("does not render when fewer than two properties are provided", () => {
    const { container } = render(
      <CompareSummary
        properties={[
          mockProperties[0],
        ]}
      />
    );

    expect(
      container.firstChild
    ).toBeNull();
  });


  it("shows the key numbers", () => {
    render(<CompareSummary properties={mockProperties} />);

    expect(screen.getByText("2 selected")).toBeInTheDocument();
    expect(screen.getByText("Mumbai")).toBeInTheDocument();
    expect(screen.getByText("₹1 Cr – ₹1.5 Cr")).toBeInTheDocument();
    expect(screen.getByText("₹50 L")).toBeInTheDocument();
  });

  it("copes with listings that have no price", () => {
    render(<CompareSummary properties={mockProperties.map((p) => ({ ...p, price: undefined }))} />);

    expect(screen.getByText("2 selected")).toBeInTheDocument();
    expect(screen.queryByText(/Price/)).not.toBeInTheDocument();
  });

  it("names the recommended property", () => {
    render(<CompareSummary properties={mockProperties} />);

    expect(screen.getByRole("complementary", { name: "Comparison recommendation" })).toHaveTextContent(
      /Best overall balance: Skyline Heights/
    );
  });
});
