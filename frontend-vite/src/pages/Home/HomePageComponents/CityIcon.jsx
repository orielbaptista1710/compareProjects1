import { Building2 } from "lucide-react";

const WAVE = "c2-1.5 4.5-1.5 6.5 0s4.5 1.5 6.5 0 4.5-1.5 6.5 0 4.5 1.5 6.5 0";
const grape = (x, y) => `M${x - 3} ${y}a3 3 0 1 0 6 0a3 3 0 1 0-6 0`;

// One line drawing per city in the price data, on a 32 x 32 grid.
const LANDMARKS = {
  // Gateway of India
  Mumbai: "M4 28h24M6 28V12h20v16M12 28v-8a4 4 0 0 1 8 0v8M6 12V8M10 12V7M22 12V7M26 12V8M12 12c0-5 8-5 8 0M6 16h20",
  // Atal Setu sea bridge
  "Navi Mumbai": "M2 23h28M11 28V5M21 28V5M11 7L3 23M11 7l5 16M21 7l-5 16M21 7l8 16M11 13l-4 10M21 13l4 10",
  // Shaniwar Wada fort gate
  Pune: "M3 28h26M4 28V12h6v16M22 28V12h6v16M10 10h12M13 28v-7a3 3 0 0 1 6 0v7M10 12V8h3v2h1.5V8h3v2H19V8h3v4M16 8V3l4 1.5L16 6",
  // Vidhana Soudha
  Bangalore: "M2 28h28M4 28V17h24v11M9 17v11M13 17v11M19 17v11M23 17v11M10 17v-3h12v3M11.5 14a4.5 5 0 0 1 9 0M16 9V5M4 17a2 2 0 0 1 4 0M24 17a2 2 0 0 1 4 0",
  // India Gate
  Delhi: "M5 28h22M7 28V11h18v17M12 28V18a4 4 0 0 1 8 0v10M5 11h22M8 11V8h16v3M12 8V6h8v2M7 15h4M21 15h4",
  // Charminar
  Hyderabad: "M4 28h24M5 28V8h3v20M24 28V8h3v20M5 8a1.5 2.5 0 0 1 3 0M24 8a1.5 2.5 0 0 1 3 0M6.5 5.5V3M25.5 5.5V3M8 14h16M8 18h16M12 28v-3a4 4 0 0 1 8 0v3M12 18v-4M16 18v-4M20 18v-4M11 14v-3h10v3",
  // City of lakes
  Thane: `M15 4v14M15 5l8 13H9l6-10M6 21h20l-3 4H9zM3 28${WAVE}`,
  // Laxmi Vilas Palace
  Vadodara: "M2 28h28M4 28V18h9M19 18h9v10M13 28V9h6v19M13 9a3 4 0 0 1 6 0M16 5V2.5M4 18a2.5 3 0 0 1 5 0M23 18a2.5 3 0 0 1 5 0M14.5 28v-4a1.5 1.5 0 0 1 3 0v4M13 14h6M7 22v2M10 22v2M22 22v2M25 22v2",
  // High-rise skyline
  Noida: "M3 28h26M5 28V13h7M12 28V5h8v23M20 10h7v18M15 9h2M15 13h2M15 17h2M15 21h2M8 17h1M8 21h1M23 14h1M23 18h1M23 22h1",
  // Temple gopuram
  Chennai: "M3 28h26M6 28l1-5h18l1 5M8 23l1-5h14l1 5M10 18l1-5h10l1 5M12 13l1-4h6l1 4M13 9a3 3 0 0 1 6 0M16 6V3.5M14 28v-3a2 2 0 0 1 4 0v3",
  // Beach palm
  "North Goa": "M3 28c4-3 22-3 26 0M16 26c1-6 0-11-2-15M14 11c-4-3-8-2-10 1M14 11c-5 0-7 3-7 7M14 11c0-4 3-6 7-6M14 11c4-2 8 0 9 4M14 11c3 1 5 4 4 8",
  // Racing circuit
  "Greater Noida": "M6 29V4h20v15H6M6 9h20M6 14h20M11 4v15M16 4v15M21 4v15",
  // Hawa Mahal
  Jaipur: "M3 28h26M5 28v-9h22v9M8 19v-6h16v6M11 13V8h10v5M13.5 8a2.5 3 0 0 1 5 0M16 5V3M9 28v-4a1.5 1.5 0 0 1 3 0v4M14.5 28v-4a1.5 1.5 0 0 1 3 0v4M20 28v-4a1.5 1.5 0 0 1 3 0v4M12 16.5v-.5M16 16.5v-.5M20 16.5v-.5M5 19a1.5 2 0 0 1 3 0M24 19a1.5 2 0 0 1 3 0M8 13a1.5 2 0 0 1 3 0M21 13a1.5 2 0 0 1 3 0",
  // Howrah Bridge
  Kolkata: "M2 22h28M9 27V6M23 27V6M2 19L9 6c3 6 11 6 14 0l7 13M5.5 22v-9M13 22V10M16 22V10.5M19 22V10M26.5 22v-9M9 14l4 8M23 14l-4 8",
  // Submarine museum
  Visakhapatnam: `M4 18c0-3 3-4 6-4h14c3 0 5 2 5 4s-2 4-5 4H10c-3 0-6-1-6-4zM14 14l1-5h5l1 5M17.5 9V5h3M3 14v8M13 18h.01M18 18h.01M23 18h.01M3 28${WAVE}`,
  // Rumi Darwaza
  Lucknow: "M3 28h26M5 28V14C5 8 10 5 16 5s11 3 11 9v14M10 28V17c0-4 3-6 6-7 3 1 6 3 6 7v11M16 5V2M9 7.5L7.5 5M23 7.5L24.5 5M13 28v-5a3 3 0 0 1 6 0v5M5 17h5M22 17h5",
  // Deekshabhoomi stupa
  Nagpur: "M2 28h28M5 28v-5h22v5M7 23a9 10 0 0 1 18 0M16 13V5M13.5 10.5h5M14.5 8h3M14 28v-5M18 28v-5",
  // Glass office towers
  Gurgaon: "M3 28h26M7 28V9c5-1 9-3 12-6v25M19 13h6v15M7 14l12-4M7 19l12-3M7 24l12-2M22 17v1M22 21v1",
  // Sea coast
  Palghar: `M10 16a6 6 0 0 1 12 0M16 4v3M6 8l2 2M26 8l-2 2M3 16h26M3 22${WAVE}M3 27${WAVE}`,
  // Cricket stadium
  Mohali: "M3 20c0-3 6-5 13-5s13 2 13 5v4c0 3-6 5-13 5S3 27 3 24zM3 20c0 3 6 5 13 5s13-2 13-5M6 16V7M26 16V7M4 4h4v3H4zM24 4h4v3h-4zM13 20h6",
  // Diamond trade
  Surat: "M9 6h14l6 7-13 14L3 13zM3 13h26M9 6l3 7 4 14 4-14 3-7M12 13l4-7 4 7",
  // Vineyards
  Nashik: `M16 9V3M16 6c2-4 7-4 9-1-2 3-6 4-9 1${[[10, 12], [16, 12], [22, 12], [13, 17.5], [19, 17.5], [16, 23]].map(([x, y]) => grape(x, y)).join("")}`,
};

// A city added to the price data later shows a plain building until it is drawn here.
const CityIcon = ({ city, size }) =>
  LANDMARKS[city] ? (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={LANDMARKS[city]} />
      {city === "Greater Noida" && (
        <path fill="currentColor" stroke="none" d="M6 4h5v5H6zM16 4h5v5h-5zM11 9h5v5h-5zM21 9h5v5h-5zM6 14h5v5H6zM16 14h5v5h-5z" />
      )}
    </svg>
  ) : (
    <Building2 size={size} strokeWidth={1.5} aria-hidden="true" />
  );

export default CityIcon;
