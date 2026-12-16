import { useState } from "react";
import { StarRatingInput } from "./StarRating";

const MAX_COMMENT_LENGTH = 1000;

function ReviewForm({
  initialRating = 0,
  initialComment = "",
  submitLabel = "Submit Review",
  submittingLabel = "Submitting...",
  onSubmit,
  onCancel = null,
  submitting = false,
  serverError = "",
}) {
  const [rating, setRating] = useState(Number(initialRating) || 0);
  const [comment, setComment] = useState(initialComment || "");
  const [validationError, setValidationError] = useState("");

  const trimmedLength = comment.trim().length;
  const remaining = MAX_COMMENT_LENGTH - comment.length;

  const handleFormSubmit = async (event) => {
    event.preventDefault();
    setValidationError("");

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      setValidationError("Please choose a star rating from 1 to 5.");
      return;
    }

    const trimmed = comment.trim();
    if (trimmed.length > MAX_COMMENT_LENGTH) {
      setValidationError(
        `Written feedback must not exceed ${MAX_COMMENT_LENGTH} characters.`
      );
      return;
    }

    await onSubmit({ rating, comment: trimmed });
  };

  const activeError = validationError || serverError;

  return (
    <form onSubmit={handleFormSubmit} className="space-y-4" noValidate>
      <div>
        <label
          htmlFor="review-rating"
          className="mb-2 block text-xs font-bold uppercase tracking-wider text-stone-600"
        >
          Overall Rating
        </label>
        <StarRatingInput
          id="review-rating"
          value={rating}
          onChange={(next) => {
            setRating(next);
            if (validationError) setValidationError("");
          }}
          disabled={submitting}
        />
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label
            htmlFor="review-comment"
            className="text-xs font-bold uppercase tracking-wider text-stone-600"
          >
            Write Feedback{" "}
            <span className="font-normal normal-case text-stone-400">
              (optional)
            </span>
          </label>
          <span
            className={`text-xs font-medium ${
              remaining < 0 ? "text-rose-600" : "text-stone-400"
            }`}
          >
            {trimmedLength} / {MAX_COMMENT_LENGTH}
          </span>
        </div>
        <textarea
          id="review-comment"
          rows={3}
          maxLength={MAX_COMMENT_LENGTH}
          disabled={submitting}
          value={comment}
          onChange={(event) => {
            setComment(event.target.value);
            if (validationError) setValidationError("");
          }}
          placeholder="How was the food quality, packaging, and taste?"
          className="w-full rounded-2xl border border-orange-200 bg-[#fffaf7] px-4 py-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#e23d28] focus:bg-white focus:outline-none disabled:opacity-60"
        />
      </div>

      {activeError && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
        >
          {activeError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="cursor-pointer rounded-full bg-[#e23d28] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#c83120] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? submittingLabel : submitLabel}
        </button>

        {onCancel && (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="cursor-pointer rounded-full border border-stone-200 bg-white px-5 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

export default ReviewForm;
