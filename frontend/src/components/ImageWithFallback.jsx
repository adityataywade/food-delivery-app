import { useState } from "react";

const FALLBACK_IMAGE_DATA_URI =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400">' +
      '<rect width="600" height="400" fill="#fff4ee"/>' +
      '<circle cx="300" cy="180" r="64" fill="#ffe1cf"/>' +
      '<text x="300" y="290" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="600" fill="#9a3412">Image unavailable</text>' +
      "</svg>"
  );

function ImageWithFallback({
  src,
  alt,
  className = "",
  loading = "lazy",
}) {
  const [failedSrc, setFailedSrc] = useState(null);
  const resolvedSrc = !src || failedSrc === src ? FALLBACK_IMAGE_DATA_URI : src;

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      loading={loading}
      onError={() => {
        if (src && failedSrc !== src) {
          setFailedSrc(src);
        }
      }}
      className={className}
    />
  );
}

export default ImageWithFallback;
