//DO I MAKE THIS CITY CONTEXT CONCIOUS??
// ResultsHeader 
import { Loader2 } from "lucide-react";
import Skeleton from "react-loading-skeleton";
import { SORT_OPTIONS } from "../../../../utils/sortOptions";
import SelectMenu from "../../../../shared/SelectMenu/SelectMenu";
import HeroSkyline from "../../../../pages/Home/HomePageComponents/HeroSkyline";

const ResultsHeader = ({
  totalMatched, 
  filters,
  sortBy,
  setSortBy,
  page,
  limit = 12,
  isLoading,
  isFetching,
}) => {
  const from = totalMatched === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, totalMatched);

  return (
    <div className="results-header skyline-on-navy">
      <HeroSkyline />
      <div className="results-info">
        <h1>
          {isLoading ? (
            <Skeleton width={220} height={28} />
          ) : (
            <>
              <span className="results-count">{totalMatched.toLocaleString()}</span>{" "}
              {totalMatched === 1 ? "Property" : "Properties"}
              {filters.city && (
                <span> in {filters.city}</span>
              )}
              {filters.locality?.length === 1 && (
                <span>, {filters.locality[0]}</span>
              )}
              {isFetching && !isLoading && (
                <Loader2
                  size={16}
                  className="results-fetching-spinner"
                />
              )}
            </>
          )}
        </h1>

        <p className="results-subtitle">
          {isLoading ? (
            <Skeleton width={280} height={16} />
          ) : totalMatched > 0 ? (
            <>
              Showing {from}–{to} of {totalMatched.toLocaleString()}
              {filters.search && ` matching "${filters.search}"`}
            </>
          ) : (
            "No properties match your current filters"
          )}
        </p>
      </div>

      <div className="results-controls">
        <div className="sort-dropdown">
          <span className="sort-dropdown__label" aria-hidden="true">Sort by</span>
          <SelectMenu
            label="Sort by"
            options={SORT_OPTIONS}
            value={sortBy}
            onChange={setSortBy}
            disabled={isLoading}
          />
        </div>
      </div>
    </div>
  );
};

export default ResultsHeader;