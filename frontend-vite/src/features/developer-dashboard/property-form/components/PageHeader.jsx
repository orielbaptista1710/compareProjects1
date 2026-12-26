// features/developer-dashboard/property-form/components/PageHeader.jsx
// Breadcrumb, page title and the form's actions. "Publish listing" is the
// form's submit button; it stays disabled until propertySchema accepts every
// field, and the helper text says why.
import { useSectionStatusContext } from "../hooks/sectionStatusContext";
import HeroSkyline from "../../../../pages/Home/HomePageComponents/HeroSkyline";
import { publishHintFor, submitLabelFor } from "./publishText";

const PageHeader = ({
  isEditing,
  isSubmitting,
  isAdding,
  isUpdating,
  onCancel,
  onShowListings,
}) => {
  const status = useSectionStatusContext();
  const { canPublish } = status;
  const hint = publishHintFor(status);
  const submitLabel = submitLabelFor({ isEditing, isAdding, isUpdating });

  return (
    <header className="spf-page-header skyline-on-navy">
      <HeroSkyline />
      <div className="spf-page-header__text">
        <nav aria-label="Breadcrumb" className="spf-breadcrumb">
          <ol>
            <li>
              {onShowListings ? (
                <button type="button" className="spf-breadcrumb__link" onClick={onShowListings}>
                  Listings
                </button>
              ) : (
                <span>Listings</span>
              )}
            </li>
            <li aria-current="page">{isEditing ? "Edit listing" : "New listing"}</li>
          </ol>
        </nav>
        <h1 className="spf-page-header__title">
          {isEditing ? "Edit listing" : "Post your property"}
        </h1>
      </div>

      <div className="spf-page-header__actions">
        {hint && (
          <p className="spf-page-header__hint" id="spf-publish-hint">
            {hint}
          </p>
        )}
        {isEditing && (
          <button type="button" className="spf-btn spf-btn--quiet" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </button>
        )}
        <button
          type="submit"
          className="spf-btn spf-btn--primary"
          disabled={!canPublish || isSubmitting}
          aria-busy={isSubmitting}
          aria-describedby={canPublish ? undefined : "spf-publish-hint"}
        >
          {submitLabel}
        </button>
      </div>
    </header>
  );
};

export default PageHeader;
