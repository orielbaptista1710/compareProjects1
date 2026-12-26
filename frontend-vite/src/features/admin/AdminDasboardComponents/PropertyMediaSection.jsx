// src/components/Admin/PropertyMediaSection.js
import { Box, Typography, Stack } from "@mui/material";
import { fallbackImg } from "../../../utils/placeholderImage";

const Img = ({ src, alt, width = 120, height = 80 }) => (
  <Box
    component="img"
    src={src || fallbackImg}
    alt={alt}
    width={width}
    height={height}
    sx={{ borderRadius: 1, objectFit: "cover" }}
    onError={(e) => {
      e.target.onerror = null;
      e.target.src = fallbackImg;
    }}
  />
);

export default function PropertyMediaSection({ property }) {
  if (!property) return null;

  const { coverImage, galleryImages, floorPlans, mediaFiles, virtualTours } = property;

  return (
    <Box>
      {/* ---------------- COVER IMAGE ---------------- */}
      <Typography variant="subtitle2" gutterBottom>
        Cover Image
      </Typography>
      {coverImage?.url ? (
        <Img src={coverImage.url} alt="Cover Image" width="100%" height={300} />
      ) : (
        <Typography>No cover image</Typography>
      )}

      {/* ---------------- GALLERY ---------------- */}
      <Box sx={{ mt: 3 }}>
        <Typography variant="subtitle2">Gallery Images</Typography>
        {galleryImages?.length ? (
          <Stack direction="row" spacing={2} sx={{ overflowX: "auto", py: 1 }}>
            {galleryImages.map((img, i) => (
              <Img key={i} src={img.url || img.src} alt={img.caption || "Gallery"} />
            ))}
          </Stack>
        ) : (
          <Typography>No gallery images</Typography>
        )}
      </Box>

      {/* ---------------- FLOOR PLANS ---------------- */}
      <Box sx={{ mt: 3 }}>
        <Typography variant="subtitle2">Floor Plans</Typography>
        {floorPlans?.length ? (
          <Stack direction="row" spacing={2} sx={{ overflowX: "auto", py: 1 }}>
            {floorPlans.map((fp, i) => (
              <Box key={i} sx={{ textAlign: "center" }}>
                <Img src={fp.imageUrl} alt="Floor Plan" />
                <Typography variant="caption">{fp.planType}</Typography>
              </Box>
            ))}
          </Stack>
        ) : (
          <Typography>No floor plans</Typography>
        )}
      </Box>

      {/* ---------------- MEDIA FILES ---------------- */}
      <Box sx={{ mt: 3 }}>
        <Typography variant="subtitle2">Media Files</Typography>

        {mediaFiles?.length ? (
          <Stack direction="row" spacing={2} sx={{ overflowX: "auto", py: 1 }}>
            {mediaFiles.map((m, i) => (
              <Box key={i}>
                {m.type === "image" ? (
                  <Img src={m.src} alt="Media Image" />
                ) : (
                  <video
                    src={m.src}
                    width={160}
                    height={100}
                    controls
                    style={{ borderRadius: 8 }}
                  />
                )}
              </Box>
            ))}
          </Stack>
        ) : (
          <Typography>No media files</Typography>
        )}
      </Box>

      {/* ---------------- VIRTUAL TOURS ---------------- */}
      <Box sx={{ mt: 3 }}>
        <Typography variant="subtitle2">Virtual Tours</Typography>

        {virtualTours?.length ? (
          <Stack direction="row" spacing={2} sx={{ overflowX: "auto", py: 1 }}>
            {virtualTours.map((vt, i) => (
              <Box key={i}>
                <a href={vt.url} target="_blank" rel="noopener noreferrer">
                  <Img src={vt.thumbnail} alt="Virtual Tour" />
                </a>
                <Typography variant="caption">{vt.type}</Typography>
              </Box>
            ))}
          </Stack>
        ) : (
          <Typography>No virtual tours</Typography>
        )}
      </Box>
    </Box>
  );
}
