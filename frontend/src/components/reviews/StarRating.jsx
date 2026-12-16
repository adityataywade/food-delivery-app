import { useState } from "react";
import { FiStar } from "react-icons/fi";

const RATING_LABELS = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very Good",
  5: "Excellent",
};

export function StarRatingDisplay({ rating, size = 15, showNumeric = false }) {
  const numeric = Math.max(0, Math.min(5, Number(rating) || 0));

  return (
    <div
      className="inline-flex items-center gap-1"
      aria-label={`Rated ${numeric} out of 5 stars`}
    >
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= Math.round(numeric);
          return (
            <FiStar
              key={star}
              size={size}
              aria-hidden="true"
              className={
                filled
                  ? "fill-amber-400 text-amber-500"
                  : "text-stone-300"
              }
            />
          );
        })}
      </div>
      {showNumeric && (
        <span className="ml-1 text-xs font-bold text-stone-700">
          {numeric.toFixed(1)}
        </span>
      )}
    </div>
  );
}

export function StarRatingInput({
  value = 0,
  onChange,
  disabled = false,
  id = "review-rating",
}) {
  const [hovered, setHovered] = useState(0);
  const activeValue = hovered || Number(value) || 0;

  return (
    <div id={id} role="group" aria-label="Select rating from 1 to 5 stars">
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="inline-flex items-center gap-1"
          onMouseLeave={() => setHovered(0)}
        >
          {[1, 2, 3, 4, 5].map((star) => {
            const selected = star <= activeValue;
            const isExact = Number(value) === star;
            return (
              <button
                key={star}
                type="button"
                disabled={disabled}
                aria-label={`Rate ${star} ${star === 1 ? "star" : "stars"}`}
                aria-pressed={isExact}
                onMouseEnter={() => !disabled && setHovered(star)}
                onClick={() => onChange(star)}
                className="cursor-pointer rounded-lg p-1.5 transition hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e23d28] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FiStar
                  size={24}
                  aria-hidden="true"
                  className={
                    selected
                      ? "fill-amber-400 text-amber-500"
                      : "text-stone-300 hover:text-amber-300"
                  }
                />
              </button>
            );
          })}
        </div>

        <span className="text-xs font-semibold text-stone-600">
          {activeValue > 0
            ? `${activeValue}/5 · ${RATING_LABELS[activeValue]}`
            : "Tap a star to rate"}
        </span>
      </div>
    </div>
  );
}
