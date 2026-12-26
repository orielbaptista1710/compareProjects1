// src/pages/PropertyPage/PropertyPage.jsx
import {
  useState, useRef, useCallback, useMemo, lazy, Suspense,
} from 'react';
import { useParams, Link } from 'react-router-dom';

import useHeartProperty from '../../hooks/useHeartProperty';
import shareLink from '../../utils/shareLink';
import { useCompare } from '../../contexts/CompareContext';
import Seo from '../../database/Seo';
import { bhkLabel, formatCurrencyShort } from '../../utils/formatters';

import { useProperty } from '../../hooks/useProperty';
import { useProjectUnits } from '../../hooks/useProjectUnits';
import { getDownloadUrl, getOptimizedImageUrl } from '../../utils/propertyHelpers';
import { floorText } from '../../features/listings/floor';

import './PropertyPage.css';

import {
  Heart, Share2, Download,
  MapPin, BadgeCheck, Scale,
} from 'lucide-react';

import PropertyGallery  from '../../features/properties/components/PropertyGallery/PropertyGallery';
import PropertyDetails  from '../../features/properties/components/PropertyDetails/PropertyDetails';
import ContactFormm     from '../../features/property-details/components/section/PropertyPgContactFormm/ContactFormm';
import QuickLinks       from '../../features/property-details/components/section/QuickLinks/QuickLinks';
import HeroSkyline      from '../Home/HomePageComponents/HeroSkyline';
import CompareBar       from '../../shared/CompareBar/CompareBar';
import Card             from '../../features/property-details/components/PropertyPageComponents/Card';
import SectionFallback  from '../../features/property-details/components/PropertyPageComponents/SectionFallback';
import StickyTabBar     from '../../features/property-details/components/PropertyPageComponents/StickyTabBar';

const PageLocationSection   = lazy(() => import('../../features/property-details/components/section/PropertyLocation/PageLocationSection'));
const FloorPlanView     = lazy(() => import('../../features/property-details/components/section/FloorPlans/FloorPlanView'));
const FAQSection        = lazy(() => import('../../features/property-details/components/section/FAQSection/FAQSection'));
const IconTabContent    = lazy(() => import('../../features/property-details/components/section/IconTabContent/IconTabContent'));
const BrochurePreview   = lazy(() => import('../../features/property-details/components/section/Brochure/BrochurePreview'));
const NewsReview        = lazy(() => import('../../components/NewsReview'));
const RelatedProperties = lazy(() => import('../../features/property-details/components/section/RelatedProperties/RelatedProperties'));


const ALL_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: "amenities",  label: "Amenities"   },
  { id: "locality",   label: "Location"    },
  { id: "floorplans", label: "Floor Plans" },
  { id: "builder",    label: "Brochure"    },
  { id: "faq",        label: "FAQ"         },

];

function PropertyPage() {
  const { id } = useParams();

  const { property, loading, error } = useProperty(id);
  // Sibling units of the same project (empty for ungrouped listings) —
  // powers the "other configurations" switcher below the hero.
  const { units: projectUnits } = useProjectUnits(property?._id);

  const [showFull,  setShowFull]  = useState(false);

  const sectionRefs = useRef({});

  const { isSaved, handleToggleHeart } = useHeartProperty(property?._id);
  const { compareList, addToCompare, removeFromCompare } = useCompare();

  const isCompared = useMemo(
    () => compareList.some((p) => p._id === property?._id),
    [compareList, property]
  );

  const handleCompareToggle = useCallback(() => {
    if (!property) return;
    isCompared ? removeFromCompare(property._id) : addToCompare(property);
  }, [property, isCompared, addToCompare, removeFromCompare]);

  const setRef = useCallback((tid) => (el) => {
    sectionRefs.current[tid] = el;
  }, []);

  // ── Derived data ─────────────────────────────────────────────
  const keyDetails = useMemo(() => {
    if (!property) return [];
    return [
      { label: 'Property Type',   value: property.propertyType },
      { label: 'BHK',             value: property.bhk === 0 ? bhkLabel(0, property.propertyType) : property.bhk },
      { label: 'Bathrooms',       value: property.bathrooms },
      {
        label: 'Property Area',
        value: property.area?.value
          ? `${new Intl.NumberFormat('en-IN').format(property.area.value)} ${property.area.unit || 'sqft'}`
          : null,
      },
      { label: 'Furnishing',      value: property.furnishing },
      {
        label: 'Parking',
        value: Array.isArray(property.parkings) && property.parkings.length
          ? property.parkings.join(', ') : null,
      },
      { label: 'Age of Property', value: property.ageOfProperty },
      { label: 'Total Floors',    value: property.totalFloors },
      { label: 'Floor No.',       value: property.floor != null ? floorText(property.floor) : null },
      { label: 'Facing',          value: property.facing },
      { label: 'Balconies',       value: property.balconies },
      { label: 'Wing',            value: property.wing },
    ].filter(({ value }) => value != null && value !== '');
  }, [property]);

  const additionalInfo = useMemo(() => {
    if (!property) return [];
    return [
      { label: 'Developer',        value: property.developerName },
      { label: 'RERA Approved',    value: property.reraApproved != null ? (property.reraApproved ? 'Yes' : 'No') : null },
      { label: 'RERA Number',      value: property.reraApproved && property.reraNumber ? property.reraNumber : null },
      { label: 'Price Negotiable', value: property.priceNegotiable != null ? (property.priceNegotiable ? 'Yes' : 'No') : null },
      {
        label: 'Available From',
        value: (property.availableFrom ?? property.reraDate)
          ? new Date(property.availableFrom ?? property.reraDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
          : null,
      },
      { label: 'Units Available',  value: property.unitsAvailable },
    ].filter(({ value }) => value != null && value !== '');
  }, [property]);

  const visibleTabs = useMemo(() => {
    if (!property) return ALL_TABS;
    const amenCount =
      (property.amenities?.length || 0) +
      (property.facilities?.length || 0) +
      (property.security?.length || 0);
    return ALL_TABS.filter(({ id: tid }) => {
      if (tid === 'amenities')  return amenCount > 0;
      if (tid === 'floorplans') return (property.floorPlans?.length || 0) > 0;
      if (tid === 'builder')    return !!property.brochure;
      if (tid === 'locality')   return !!(property.address || property.mapLink || property.landmarks?.length);
      return true;
    });
  }, [property]);

  const hasAmenities = useMemo(() =>
    property && ((property.amenities?.length || 0) + (property.facilities?.length || 0) + (property.security?.length || 0)) > 0,
  [property]);

  const hasLocation = useMemo(() =>
    property && !!(property.address || property.mapLink || property.landmarks?.length),
  [property]);

  // ── Share handler ────────────────────────────────────────────
  const handleShare = useCallback(() => {
    shareLink({ title: property?.title, url: window.location.href });
  }, [property?.title]);

  // ── Loading / error states ───────────────────────────────────
  if (loading) return (
    <div className="pp-loading" role="status">
      <div className="pp-loading__ring" />
      <span>Loading property…</span>
    </div>
  );
  if (error)     return <div className="pp-state pp-state--error" role="alert">{error}</div>;
  if (!property) return <div className="pp-state">Property not found</div>;

  const developerAvatarSrc = property.developerAvatar?.thumbnail || property.developerAvatar?.url;
  // ── Render ───────────────────────────────────────────────────
  return (
    <div className="pp-root">
      <Seo title={property.title} description={property.description} />

      <div className="pp-layout">

        <main className="pp-content">

          <PropertyGallery
            coverImage={property.coverImage}
            galleryImages={property.galleryImages}
            mediaFiles={property.mediaFiles}
          />

          {/* hero */}
          <div className="pd-hero skyline-on-navy">
            <HeroSkyline />
            <div className="pd-hero__top">
              {developerAvatarSrc && (
                <div className="pp-dev-avatar">
                  <img
                    src={getOptimizedImageUrl(developerAvatarSrc, { width: 96, height: 96, crop: 'fit' })}
                    alt={property.developerName || 'Developer'}
                    width={48}
                    height={48}
                  />
                </div>
              )}
              <div className="pd-hero__title-col">
                <h1 className="pd-hero__title">{property.title}</h1>
                {(property.locality || property.city) && (
                  <p className="pd-hero__loc">
                    <MapPin size={15} strokeWidth={2} aria-hidden="true" />
                    {[property.locality, property.city, property.state].filter(Boolean).join(', ')}
                    {property.pincode ? ` – ${property.pincode}` : ''}
                  </p>
                )}
                {(property.reraApproved || property.reraNumber) && (
                  <div className="pp-trust-strip">
                    {property.reraApproved && (
                      <span className="pp-trust-badge pp-trust-badge--ok">
                        <BadgeCheck size={14} aria-hidden="true" /> RERA Approved
                      </span>
                    )}
                    {property.reraNumber && (
                      <span className="pp-trust-badge">RERA Number: {property.reraNumber}</span>
                    )}
                  </div>
                )}
              </div>
              <span className="pd-hero__price">{formatCurrencyShort(property.price)}</span>
            </div>

            <PropertyDetails property={property} />

            <div className="pd-hero__btns">
              <button
                type="button"
                className={`pd-hero-btn pd-hero-btn--main ${isCompared ? 'is-on' : ''}`}
                onClick={handleCompareToggle}
                aria-pressed={isCompared}
              >
                <Scale size={16} aria-hidden="true" />
                {isCompared ? 'Added to Compare' : 'Add to Compare'}
              </button>
              <button
                type="button"
                className={`pd-hero-btn ${isSaved ? 'pd-hero-btn--saved' : ''}`}
                onClick={handleToggleHeart}
                aria-pressed={isSaved}
              >
                <Heart size={16} aria-hidden="true" /> {isSaved ? 'Saved' : 'Save'}
              </button>
              <button type="button" className="pd-hero-btn" onClick={handleShare}>
                <Share2 size={16} aria-hidden="true" /> Share
              </button>
            </div>
          </div>

          {/* Other configurations in this project — only when siblings exist */}
          {projectUnits.length > 1 && (
            <div className="pp-config-card">
              <h2 className="pp-config-label">Other configurations in this project</h2>
              <div className="pp-config-row">
                {projectUnits.map((unit) => {
                  const isActive = unit._id === property._id;
                  return (
                    <Link
                      key={unit._id}
                      to={`/property/${unit._id}`}
                      className={`pp-config-tile ${isActive ? 'pp-config-tile--active' : ''}`}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={(e) => { if (isActive) e.preventDefault(); }}
                    >
                      <span className="pp-config-tile__top">
                        {bhkLabel(unit.bhk, unit.propertyType) || 'Unit'}
                        {unit.price != null && ` · ${formatCurrencyShort(unit.price)}`}
                      </span>
                      {unit.area?.value && (
                        <span className="pp-config-tile__sub">
                          {unit.area.value} {unit.area.unit || 'Sq.Ft.'}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {compareList.length > 0 && (
            <CompareBar compareList={compareList} removeFromCompare={removeFromCompare} />
          )}

          <StickyTabBar tabs={visibleTabs} sectionRefs={sectionRefs} />

          {/* ═══ § OVERVIEW ═══════════════════════════ */}
          <section id="overview" ref={setRef('overview')} className="pp-section" aria-label="Overview">
            {keyDetails.length > 0 && (
              <Card title="Key Details">
                <div className="pp-key-grid">
                  {keyDetails.map(({ label, value }) => (
                    <div className="pp-key-item" key={label}>
                      <span className="pp-key-item__lbl">{label}</span>
                      <span className="pp-key-item__val">{value}</span>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {property.description && (
              <Card title="Description">
                <p className="pp-desc-text">
                  {showFull ? (property.long_description || property.description) : property.description}
                </p>
                {property.long_description && property.long_description !== property.description && (
                  <button className="pp-read-more" onClick={() => setShowFull(v => !v)}>
                    {showFull ? 'Show Less' : 'Show More'}
                  </button>
                )}
              </Card>
            )}

            {additionalInfo.length > 0 && (
              <Card title="Project Information">
                <div className="pp-key-grid">
                  {additionalInfo.map(({ label, value }) => (
                    <div className="pp-key-item" key={label}>
                      <span className="pp-key-item__lbl">{label}</span>
                      <span className="pp-key-item__val">{value}</span>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </section>

          {/* amenities */}
          {hasAmenities && (
            <section id="amenities" ref={setRef('amenities')} className="pp-section" aria-label="Amenities">
              <Card title="Amenities &amp; Facilities">
                <Suspense fallback={<SectionFallback />}>
                  <IconTabContent property={property} />
                </Suspense>
              </Card>
            </section>
          )}

          {/* location */}
          {hasLocation && (
            <section id="pp-locality" ref={setRef('locality')} className="pp-section" aria-label="Location">
              <Suspense fallback={<SectionFallback />}>
                <PageLocationSection property={property} />
              </Suspense>
            </section>
          )}

          {/* floor plans */}
          {property.floorPlans?.length > 0 && (
            <section id="floorplans" ref={setRef('floorplans')} className="pp-section" aria-label="Floor Plans">
              <Card title="Floor Plans">
                <Suspense fallback={<SectionFallback />}>
                  <FloorPlanView floorPlans={property.floorPlans} property={property} />
                </Suspense>
              </Card>
            </section>
          )}

          {/* brochure */}
          {property.brochure && (
            <section id="builder" ref={setRef('builder')} className="pp-section" aria-label="Project Brochure">
              <Card title="Project Brochure">
                <Suspense fallback={<SectionFallback />}>
                  <BrochurePreview brochure={property.brochure} title="Project Brochure" />
                </Suspense>
              </Card>
            </section>
          )}

          {/* faq */}
          <section id="faq" ref={setRef('faq')} className="pp-section" aria-label="FAQ">
            <Card title="Frequently Asked Questions">
              <Suspense fallback={<SectionFallback />}>
                <FAQSection property={property} />
              </Suspense>
            </Card>
          </section>

          {/* ═══ § NEWS ═══════════════════════════════ */}
          <section aria-label="News and Insights">
            <Card>
              <Suspense fallback={<SectionFallback />}>
                <NewsReview />
              </Suspense>
            </Card>
          </section>

          <Suspense fallback={null}>
            <RelatedProperties propertyId={property._id} />
          </Suspense>

        </main>

        {/* ═══════════════ SIDEBAR ═══════════════════ */}
        <aside className="pp-sidebar" aria-label="Enquiry">

          <ContactFormm property={property} />

          {property.brochure && (
            <a
              href={getDownloadUrl(property.brochure)}
              target="_blank"
              rel="noopener noreferrer"
              className="pp-dl-btn"
              aria-label="Download Brochure"
            >
              <Download size={15} strokeWidth={2.2} /> Download Brochure
            </a>
          )}

        </aside>
      </div>

      <QuickLinks property={property} />
    </div>
  );
}

export default PropertyPage;