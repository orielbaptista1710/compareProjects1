// models/PriceTrend.js
import mongoose from "mongoose";

// Yearly price data per project, imported from a spreadsheet and only read by
// this app. Other columns (price_2019, "2019 - 2020 ", ...) exist but are unused.
// ppsqft_<year> is Mixed because some rows hold the text "#DIV/0!".
export const TREND_YEARS = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];

const priceTrendSchema = new mongoose.Schema(
  {
    city: String,
    sourceUrl: String,
    ...Object.fromEntries(TREND_YEARS.map((y) => [`ppsqft_${y}`, mongoose.Schema.Types.Mixed])),
  },
  { collection: "price_trend" }
);

export default mongoose.model("PriceTrend", priceTrendSchema);
