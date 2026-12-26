// sections/ListingMediaSection.jsx
// Photos (each with the area it shows, and one marked as cover), a YouTube video link and, for developers and
// agents, a PDF brochure. All optional.
//
// The form holds only links, in the same shape the API stores:
//   coverImage    { url, thumbnail, category }   the photo buyers see first
//   galleryImages [{ url, thumbnail, category }] the rest, in display order
//   brochure      { url }
//   videoUrl      a YouTube link (sent as a virtualTours entry on submit)
// Files go straight from the browser to storage (features/listings/media).
import { useCallback, useEffect, useRef, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import toast from "react-hot-toast";
import { Check, ChevronLeft, ChevronRight, FileText, ImagePlus, Trash2, X } from "lucide-react";
import {
  BROCHURE_MAX_BYTES,
  MAX_PHOTOS,
  PHOTO_CATEGORIES,
  PHOTO_INPUT_TYPES,
  canAddBrochure,
} from "../../../../constants/media";
import { PhotoError, resizePhoto } from "../../../listings/media/resizePhoto";
import { uploadFiles } from "../../../listings/media/uploadMedia";
import PhotoExamples from "./PhotoExamples";
import PhotoStack from "./PhotoStack";
import "./ListingMediaSection.css";

const DIRTY = { shouldDirty: true, shouldTouch: true };
const UPLOAD_FAILED = "Upload failed. Check your connection and try again.";

// One list for the screen: the cover first, then the gallery.
const toList = (cover, gallery) => [
  ...(cover?.url ? [{ ...cover, isCover: true }] : []),
  ...(Array.isArray(gallery) ? gallery : []),
];

// Only what the API stores for a photo
const toStored = ({ url, thumbnail, category, caption }) => ({
  url,
  ...(thumbnail && { thumbnail }),
  ...(category && { category }),
  ...(caption && { caption }),
});

// The API explains 4xx answers (not verified, too many uploads, uploads off)
const errorText = (err) => {
  if (err instanceof PhotoError) return err.message;
  return err?.response?.data?.message || err?.response?.data?.error || UPLOAD_FAILED;
};

// Every PDF starts with "%PDF-"; a renamed file doesn't. (The server checks
// the stored file's type and size again when the listing is saved.)
const firstBytes = (file, count) =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new TextDecoder().decode(reader.result));
    reader.onerror = () => resolve("");
    reader.readAsArrayBuffer(file.slice(0, count));
  });
const isPdf = async (file) => file.type === "application/pdf" && (await firstBytes(file, 5)) === "%PDF-";

// Photos with no area, or one the form no longer offers, count as "Other".
const areaOf = (photo) => (PHOTO_CATEGORIES.some((c) => c.id === photo.category) ? photo.category : "other");

const areaOptions = PHOTO_CATEGORIES.map((c) => (
  <option key={c.id} value={c.id}>{c.label}</option>
));

const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;

const ListingMediaSection = ({ role }) => {
  const {
    control,
    register,
    setValue,
    getValues,
    formState: { errors },
  } = useFormContext();

  const cover = useWatch({ control, name: "coverImage" });
  const gallery = useWatch({ control, name: "galleryImages" });
  const brochure = useWatch({ control, name: "brochure" });

  // The two choices for the photos added next
  const [area, setArea] = useState(PHOTO_CATEGORIES[0].id);
  const [asCover, setAsCover] = useState(false);

  // Photos being resized/uploaded, or that failed: { id, file, category, asCover, preview, status, message }
  const [pending, setPending] = useState([]);
  const [brochureState, setBrochureState] = useState({ busy: false, message: "" });
  const [dragging, setDragging] = useState(false);
  const photoInput = useRef(null);
  const brochureInput = useRef(null);

  // The card unmounts when another section opens. Uploads still finish and
  // land in the form; only this component's own state must not be touched.
  const mounted = useRef(true);
  const previews = useRef(new Set());
  useEffect(() => {
    mounted.current = true;
    const urls = previews.current;
    return () => {
      mounted.current = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const photos = toList(cover, gallery);
  const working = pending.filter((p) => p.status === "working").length;

  const currentList = useCallback(
    () => toList(getValues("coverImage"), getValues("galleryImages")),
    [getValues]
  );

  // A listing with photos always has a cover: the ticked one, else the first.
  const writeList = useCallback(
    (list) => {
      const nextCover = list.find((p) => p.isCover) ?? list[0];
      setValue("coverImage", nextCover ? toStored(nextCover) : "", DIRTY);
      setValue("galleryImages", list.filter((p) => p !== nextCover).map(toStored), DIRTY);
    },
    [setValue]
  );

  const dropPending = useCallback((id) => {
    setPending((list) => {
      const entry = list.find((p) => p.id === id);
      if (entry) {
        URL.revokeObjectURL(entry.preview);
        previews.current.delete(entry.preview);
      }
      return list.filter((p) => p.id !== id);
    });
  }, []);

  const uploadOne = useCallback(
    async (entry) => {
      try {
        const { image, thumb } = await resizePhoto(entry.file);
        const [url, thumbnail] = await uploadFiles(role, [
          { kind: "image", blob: image },
          { kind: "thumb", blob: thumb },
        ]);
        const photo = { url, thumbnail, category: entry.category, isCover: entry.asCover };
        const others = currentList();
        writeList([...(entry.asCover ? others.map((p) => ({ ...p, isCover: false })) : others), photo]);
        if (mounted.current) dropPending(entry.id);
      } catch (err) {
        if (!mounted.current) return;
        setPending((list) =>
          list.map((p) =>
            p.id === entry.id
              ? { ...p, status: "error", message: errorText(err), canRetry: !(err instanceof PhotoError) }
              : p
          )
        );
      }
    },
    [role, writeList, currentList, dropPending]
  );

  const addPhotos = useCallback(
    async (fileList) => {
      const files = [...(fileList ?? [])];
      if (!files.length) return;
      const room = Math.max(0, MAX_PHOTOS - photos.length - working);
      if (files.length > room) toast.error(`A listing can have up to ${MAX_PHOTOS} photos.`);

      const entries = files.slice(0, room).map((file, i) => {
        const preview = URL.createObjectURL(file);
        previews.current.add(preview);
        return { id: newId(), file, category: area, asCover: asCover && i === 0, preview, status: "working", message: "" };
      });
      setPending((list) => [...list, ...entries]);
      if (entries.length) setAsCover(false); // used up; the next photos are ordinary ones
      // One at a time: resizing a camera photo is heavy work for a phone.
      for (const entry of entries) await uploadOne(entry);
    },
    [photos.length, working, area, asCover, uploadOne]
  );

  const retry = (entry) => {
    setPending((list) => list.map((p) => (p.id === entry.id ? { ...p, status: "working", message: "" } : p)));
    uploadOne(entry);
  };

  const removePhoto = (url) => writeList(photos.filter((p) => p.url !== url));
  const makeCover = (url) => writeList(photos.map((p) => ({ ...p, isCover: p.url === url })));

  const changeArea = (url, category) => writeList(photos.map((p) => (p.url === url ? { ...p, category } : p)));

  // Swap with the previous/next photo (the cover stays first).
  const movable = photos.filter((p) => !p.isCover);
  const move = (url, step) => {
    const next = [...photos];
    const from = next.findIndex((p) => p.url === url);
    const to = from + step;
    if (from < 0 || !next[to] || next[to].isCover) return;
    [next[from], next[to]] = [next[to], next[from]];
    writeList(next);
  };

  const addBrochure = async (file) => {
    if (!file) return;
    if (!(await isPdf(file))) return setBrochureState({ busy: false, message: "The brochure must be a PDF file." });
    if (file.size > BROCHURE_MAX_BYTES) {
      return setBrochureState({ busy: false, message: "The brochure is over 10 MB. Choose a smaller PDF." });
    }
    setBrochureState({ busy: true, message: "" });
    try {
      const [url] = await uploadFiles(role, [{ kind: "brochure", blob: file }]);
      setValue("brochure", { url }, DIRTY);
      if (mounted.current) setBrochureState({ busy: false, message: "" });
    } catch (err) {
      if (mounted.current) setBrochureState({ busy: false, message: errorText(err) });
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    addPhotos(e.dataTransfer?.files);
  };

  const isEmpty = photos.length + pending.length === 0;
  const isFull = photos.length + working >= MAX_PHOTOS;
  return (
    <section aria-labelledby="media-section-title" className="form-section lms">
      <h3 id="media-section-title" className="section-title">Photos</h3>

      <div
        className={`lms-drop${dragging ? " lms-drop--over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        // Also fires when moving onto something inside the box
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
        }}
        onDrop={onDrop}
      >
        <div className="form-col lms-drop__area">
          <label htmlFor="photoArea">Which area do the photos show?</label>
          <select id="photoArea" value={area} onChange={(e) => setArea(e.target.value)}>
            {areaOptions}
          </select>
        </div>
        <label className="checkbox-row">
          <input
            type="checkbox"
            className="round-check"
            checked={asCover}
            onChange={(e) => setAsCover(e.target.checked)}
          />
          <span>Use this as the cover photo</span>
        </label>
        {/* The whole box opens the file picker; slim once there are photos to show */}
        <button
          type="button"
          className={`lms-zone${isEmpty ? "" : " lms-zone--slim"}`}
          aria-label="Add photos"
          aria-describedby="photo-zone-help"
          onClick={() => photoInput.current?.click()}
          disabled={isFull}
        >
          {isEmpty && <PhotoStack />}
          <span className="lms-zone__title">{dragging ? "Drop to add" : "Drag your photos here"}</span>
          <span id="photo-zone-help" className="lms-help">
            {isFull ? `You've added all ${MAX_PHOTOS} photos` : "JPG, PNG or WebP, up to 20 MB each"}
          </span>
          <span className="spf-btn spf-btn--primary lms-zone__btn">
            <ImagePlus aria-hidden="true" size={18} />
            Add photos
          </span>
        </button>
        <input
          ref={photoInput}
          type="file"
          className="lms-file"
          accept={PHOTO_INPUT_TYPES.join(",")}
          multiple
          tabIndex={-1}
          aria-label="Choose photos"
          onChange={(e) => {
            addPhotos(e.target.files);
            e.target.value = ""; // picking the same file again must fire a change
          }}
        />
      </div>

      {isEmpty ? (
        <p className="lms-help lms-empty">
          Buyers look at listings with photos first. They are optional, so you can also publish now and add them later.
        </p>
      ) : (
        <>
          <div className="lms-list-head">
            <h4 className="lms-subtitle">Your photos</h4>
            <span className="lms-help">{photos.length} of {MAX_PHOTOS}</span>
          </div>
          <ul className="lms-grid" aria-label="Your photos">
            {photos.map((photo, i) => {
              const at = movable.indexOf(photo);
              return (
                <li key={photo.url} className={`lms-photo${photo.isCover ? " lms-photo--cover" : ""}`}>
                  <img src={photo.thumbnail || photo.url} alt="" loading="lazy" className="lms-photo__img" />
                  <div className="lms-photo__body">
                    <select
                      aria-label={`Area shown in photo ${i + 1}`}
                      value={areaOf(photo)}
                      onChange={(e) => changeArea(photo.url, e.target.value)}
                    >
                      {areaOptions}
                    </select>
                    <label className="checkbox-row">
                      {/* Ticking another photo moves the cover; there is always one */}
                      <input
                        type="checkbox"
                        className="round-check"
                        checked={Boolean(photo.isCover)}
                        onChange={() => makeCover(photo.url)}
                      />
                      <span>Cover photo</span>
                    </label>
                    <div className="lms-photo__actions">
                      {!photo.isCover && (
                        <>
                          <button
                            type="button"
                            className="lms-icon-btn"
                            aria-label="Move photo earlier"
                            disabled={at <= 0}
                            onClick={() => move(photo.url, -1)}
                          >
                            <ChevronLeft aria-hidden="true" size={18} />
                          </button>
                          <button
                            type="button"
                            className="lms-icon-btn"
                            aria-label="Move photo later"
                            disabled={at === movable.length - 1}
                            onClick={() => move(photo.url, 1)}
                          >
                            <ChevronRight aria-hidden="true" size={18} />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="lms-icon-btn lms-icon-btn--danger"
                        aria-label="Remove photo"
                        onClick={() => removePhoto(photo.url)}
                      >
                        <Trash2 aria-hidden="true" size={18} />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}

            {pending.map((entry) => (
              <li key={entry.id} className={`lms-photo lms-photo--${entry.status}`}>
                <img src={entry.preview} alt="" className="lms-photo__img" />
                <div className="lms-photo__body">
                  {entry.status === "working" ? (
                    <span className="lms-help">Uploading…</span>
                  ) : (
                    <div className="lms-photo__error" role="alert">
                      <span>{entry.message}</span>
                      <span className="lms-photo__error-actions">
                        {/* A photo that is itself the problem can't be retried */}
                        {entry.canRetry && (
                          <button type="button" className="lms-link" onClick={() => retry(entry)}>
                            Try again
                          </button>
                        )}
                        <button type="button" className="lms-link" onClick={() => dropPending(entry.id)}>
                          Remove
                        </button>
                      </span>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="lms-sr" role="status">
        {working > 0 ? `Uploading ${working} ${working === 1 ? "photo" : "photos"}` : ""}
      </p>

      <div className="lms-notes">
        <p className="lms-help">
          Photos need to be at least 600 × 400 pixels. Up to {MAX_PHOTOS} photos.
          The cover photo is the one buyers see first.
        </p>
        <ul className="lms-rules" aria-label="Photo guidelines">
          <li className="lms-rule lms-rule--ok">
            <Check aria-hidden="true" size={16} /> Clear, well-lit photos of this property
          </li>
          <li className="lms-rule">
            <X aria-hidden="true" size={16} /> No text, phone numbers or logos on the photo
          </li>
          <li className="lms-rule">
            <X aria-hidden="true" size={16} /> No blurry photos
          </li>
          <li className="lms-rule">
            <X aria-hidden="true" size={16} /> No watermarks
          </li>
        </ul>
        <PhotoExamples />
      </div>

      <div className="form-row">
        <div className="form-col">
          <label htmlFor="videoUrl">
            YouTube video link <span className="lms-optional">(optional)</span>
          </label>
          <input
            id="videoUrl"
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://www.youtube.com/watch?v=…"
            {...register("videoUrl")}
            aria-invalid={errors.videoUrl ? "true" : undefined}
            aria-describedby="videoUrl-help"
          />
          <span id="videoUrl-help" className="lms-help">
            Upload your walkthrough video to YouTube, then paste its link here.
          </span>
          {errors.videoUrl && (
            <span className="field-error" role="alert">{errors.videoUrl.message}</span>
          )}
        </div>
      </div>

      {canAddBrochure(role) && (
        <div className="lms-brochure">
          <h4 className="lms-subtitle">Brochure <span className="lms-optional">(optional)</span></h4>
          {brochure?.url ? (
            <p className="lms-brochure__file">
              <FileText aria-hidden="true" size={20} />
              <a href={brochure.url} target="_blank" rel="noopener noreferrer">View brochure</a>
              <button type="button" className="lms-link" onClick={() => setValue("brochure", "", DIRTY)}>
                Remove
              </button>
            </p>
          ) : (
            <button
              type="button"
              className="spf-btn spf-btn--secondary"
              disabled={brochureState.busy}
              onClick={() => brochureInput.current?.click()}
            >
              {brochureState.busy ? "Uploading…" : "Add brochure"}
            </button>
          )}
          <p className="lms-help">One PDF, up to 10 MB.</p>
          {brochureState.message && (
            <span className="field-error" role="alert">{brochureState.message}</span>
          )}
          <input
            ref={brochureInput}
            type="file"
            className="lms-file"
            accept="application/pdf"
            tabIndex={-1}
            aria-label="Choose a brochure PDF"
            onChange={(e) => {
              addBrochure(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
      )}
    </section>
  );
};

export default ListingMediaSection;
