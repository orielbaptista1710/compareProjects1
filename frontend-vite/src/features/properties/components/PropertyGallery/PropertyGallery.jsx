// src/components/PropertyGallery
import { useState, useCallback, useEffect, memo, Suspense, lazy } from "react";
import { Images } from "lucide-react";
import "./PropertyGallery.css";
import { fallbackImg, getOptimizedImageUrl } from "../../../../utils/propertyHelpers";

const PropertyLightbox = lazy(() => import("./PropertyLightbox"));

// Resized copy failed: try the original once, then the placeholder drawing.
const handleImageError = (original) => (e) => {
  const img = e.currentTarget;
  img.src = img.src === original ? fallbackImg : original;
};

const PropertyGallery = ({ coverImage, galleryImages = [], mediaFiles = [] }) => {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  const images = [coverImage, ...(galleryImages ?? [])].map((img) => img?.url).filter(Boolean);
  const media = [...images, ...(mediaFiles ?? []).map((m) => m?.src).filter(Boolean)];
  const allMedia = media.length ? media : [fallbackImg];
  const thumbnails = images.slice(1, 3);

  const openLightbox = useCallback((index) => {
    setCurrentImageIndex(index);
    setLightboxOpen(true);
  }, []);

  const closeLightbox = useCallback(() => {
    setLightboxOpen(false);
  }, []);

  // Close lightbox on ESC
  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") closeLightbox();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxOpen, closeLightbox]);

  return (
    <div className={`gallery-section gallery-section--${thumbnails.length}`}>
      <button type="button" className="main-image" onClick={() => openLightbox(0)} aria-label="Open photo gallery">
        <img
          src={getOptimizedImageUrl(allMedia[0], { width: 1400, crop: "limit" })}
          alt="Main property view"
          fetchPriority="high"
          onError={handleImageError(allMedia[0])}
        />
        {allMedia.length > 1 && (
          <span className="gallery-count">
            <Images size={16} aria-hidden="true" /> View all {allMedia.length} photos
          </span>
        )}
      </button>

      {thumbnails.map((url, idx) => (
        <button
          key={`${url}-${idx}`}
          type="button"
          className="thumbnail"
          onClick={() => openLightbox(idx + 1)}
          aria-label={`Open gallery image ${idx + 2}`}
        >
          <img
            src={getOptimizedImageUrl(url, { width: 700, crop: "limit" })}
            alt={`Property gallery view ${idx + 2}`}
            decoding="async"
            onError={handleImageError(url)}
          />
        </button>
      ))}

      {/* Lightbox Overlay */}
      {lightboxOpen && (
        <Suspense fallback={null}>
          <PropertyLightbox
            media={allMedia}
            initialIndex={currentImageIndex}
            onClose={closeLightbox}
          />
        </Suspense>
      )}
    </div>
  );
};

export default memo(PropertyGallery);
