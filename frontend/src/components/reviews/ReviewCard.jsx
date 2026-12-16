import { FiCornerDownRight } from "react-icons/fi";
import { formatOrderDate } from "../../utils/orderFormatting";
import { StarRatingDisplay } from "./StarRating";

function ReviewCard({ review, subtitle = null, headerRight = null, footer = null }) {
  return (
    <article className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-stone-900">
              {review.authorName || "Customer"}
            </h3>
            {review.editedAt && (
              <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold text-stone-600">
                Edited
              </span>
            )}
          </div>
          {subtitle ? <div className="mt-0.5">{subtitle}</div> : null}
          <p className="mt-1 text-xs text-stone-400">
            {formatOrderDate(review.createdAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <StarRatingDisplay rating={review.rating} showNumeric />
          {headerRight}
        </div>
      </div>

      {review.comment ? (
        <p className="mt-3 whitespace-pre-line text-sm leading-6 text-stone-700">
          {review.comment}
        </p>
      ) : (
        <p className="mt-3 text-xs italic text-stone-400">
          Rated without a written comment.
        </p>
      )}

      {review.ownerReply?.comment && (
        <div className="mt-4 rounded-xl border border-orange-100 bg-[#fffaf7] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#e23d28]">
              <FiCornerDownRight aria-hidden="true" />
              Response from restaurant
            </p>
            {review.ownerReply.repliedAt && (
              <span className="text-[11px] text-stone-400">
                {formatOrderDate(review.ownerReply.repliedAt)}
              </span>
            )}
          </div>
          <p className="mt-1.5 whitespace-pre-line text-sm leading-6 text-stone-700">
            {review.ownerReply.comment}
          </p>
        </div>
      )}

      {footer ? <div className="mt-4 border-t border-orange-100 pt-3">{footer}</div> : null}
    </article>
  );
}

export default ReviewCard;
