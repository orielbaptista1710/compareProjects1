import React, { useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { Search } from "lucide-react";
import CheckboxGroup from "../CheckboxGroup/CheckboxGroup";
import API from "../../../../api/api";
import { useDebounce } from "../../../../hooks/useDebounceHook";

const NONE = [];

const fetchDevelopers = async (q, signal) => {
  const res = await API.get("/api/properties/developers", { params: { q }, signal });
  return res.data.developers ?? NONE;
};

// Developers to pick from: the ones with most listings, or those matching the typed name.
const DeveloperFilter = ({ value = NONE, onChange }) => {
  const [search, setSearch] = useState("");
  const q = useDebounce(search, 250).trim().toLowerCase();

  const { data: found = NONE, isLoading, isError, refetch } = useQuery({
    queryKey: ["developers", q],
    queryFn: ({ signal }) => fetchDevelopers(q, signal),
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });

  // Picked names stay on top, so they can be unticked whatever is typed.
  const options = [...value, ...found.filter((name) => !value.includes(name))];

  return (
    <>
      <div className="locality-search">
        <Search size={13} aria-hidden="true" />
        <input
          type="search"
          placeholder="Search developers..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search developers"
        />
      </div>

      {options.length > 0 && <CheckboxGroup options={options} value={value} onChange={onChange} scrollable />}
      {isLoading ? (
        <p className="filter-loading">Loading developers…</p>
      ) : isError ? (
        <p className="filter-hint" role="alert">
          Couldn&apos;t load developers.{" "}
          <button type="button" className="filter-clear-btn" onClick={() => refetch()}>
            Retry
          </button>
        </p>
      ) : found.length === 0 ? (
        <p className="filter-hint">No developers found</p>
      ) : null}
    </>
  );
};

export default React.memo(DeveloperFilter);
