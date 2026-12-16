import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { FiArrowDown, FiMessageSquare } from "react-icons/fi";
import { fetchRestaurantReviews } from "../../api/reviewApi";
import { useSocketEvents } from "../../hooks/useSocketEvents";
import { joinRestaurantReviewsRoom } from "../../socket/socketClient";
import Pagination from "../Pagination";
import RatingSummaryCard from "./RatingSummaryCard";
import ReviewCard from "./ReviewCard";

const REVIEWS_PAGE_SIZE = 6;

const DEFAULT_FILTERS = {
  rating: "all",
  sort: "newest",
  page: 1,
};

function ReviewsSkeleton() {
  return (
    <div
      className="space-y-4"
      role="status"
      aria-label="Loading customer reviews"
    >
      {Array.from({ length: 2 }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-2xl border border-orange-100 bg-white p-5"
        >
          <div className="flex justify-between">
            <div className="h-4 w-32 rounded bg-stone-200" />
            <div className="h-4 w-24 rounded bg-stone-200" />
          </div>
          <div className="mt-3 h-4 w-3/4 rounded bg-stone-100" />
          <div className="mt-2 h-4 w-1/2 rounded bg-stone-100" />
        </div>
      ))}
    </div>
  );
}

function RestaurantReviewsSection({ restaurantId, onSummaryUpdate = null }) {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [summary, setSummary] = useState({
    averageRating: 0,
    reviewCount: 0,
    distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  });
  const [reviews, setReviews] = useState([]);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    limit: REVIEWS_PAGE_SIZE,
    totalReviews: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!restaurantId) return undefined;
    const controller = new AbortController();
    const currentRequestId = ++requestIdRef.current;

    const loadReviews = async () => {
      setLoading(true);
      setErrorMessage("");

      try {
        const res = await fetchRestaurantReviews(
          restaurantId,
          {
            page: filters.page,
            limit: REVIEWS_PAGE_SIZE,
            rating: filters.rating,
            sort: filters.sort,
          },
          { signal: controller.signal }
        );

        if (
          controller.signal.aborted ||
          currentRequestId !== requestIdRef.current
        ) {
          return;
        }

        setSummary(res.summary);
        setReviews(res.reviews);
        setPagination(res.pagination);
      } catch (error) {
        if (
          controller.signal.aborted ||
          currentRequestId !== requestIdRef.current
        ) {
          return;
        }
        setErrorMessage(
          error.response?.data?.message ||
            (isAxiosError(error)
              ? "Unable to load reviews right now."
              : error.message || "Unable to load reviews right now.")
        );
      } finally {
        if (
          !controller.signal.aborted &&
          currentRequestId === requestIdRef.current
        ) {
          setLoading(false);
        }
      }
    };

    loadReviews();
    return () => controller.abort();
  }, [restaurantId, filters, retryCount]);

  useEffect(() => {
    if (!restaurantId) return undefined;
    return joinRestaurantReviewsRoom(restaurantId);
  }, [restaurantId]);

  const applySummary = (nextSummary) => {
    if (!nextSummary) return;
    setSummary(nextSummary);
    if (typeof onSummaryUpdate === "function") {
      onSummaryUpdate(nextSummary);
    }
  };

  useSocketEvents(
    {
      "review:created": (payload) => {
        if (String(payload?.restaurantId) !== String(restaurantId)) return;
        applySummary(payload.summary);
        const created = payload.review;
        if (!created?._id) return;
        const matchesRating =
          filters.rating === "all" || String(created.rating) === filters.rating;
        if (matchesRating && filters.page === 1 && filters.sort === "newest") {
          setReviews((prev) =>
            prev.some((r) => r._id === created._id) ? prev : [created, ...prev]
          );
        } else {
          setRetryCount((c) => c + 1);
        }
      },
      "review:updated": (payload) => {
        if (String(payload?.restaurantId) !== String(restaurantId)) return;
        applySummary(payload.summary);
        const updated = payload.review;
        if (!updated?._id) return;
        setReviews((prev) =>
          prev.map((item) => (item._id === updated._id ? updated : item))
        );
      },
      "review:deleted": (payload) => {
        if (String(payload?.restaurantId) !== String(restaurantId)) return;
        applySummary(payload.summary);
        if (!payload.reviewId) return;
        setReviews((prev) => prev.filter((item) => item._id !== payload.reviewId));
      },
      "review:ownerReplied": (payload) => {
        if (String(payload?.restaurantId) !== String(restaurantId)) return;
        const updated = payload.review;
        if (!updated?._id) return;
        setReviews((prev) =>
          prev.map((item) =>
            item._id === updated._id
              ? { ...item, ownerReply: updated.ownerReply }
              : item
          )
        );
      },
    },
    {
      enabled: Boolean(restaurantId),
      onReconnect: () => setRetryCount((c) => c + 1),
    }
  );

  const hasActiveFilter =
    filters.rating !== "all" || filters.sort !== "newest";

  return (
    <section className="mt-10 sm:mt-12" aria-labelledby="reviews-heading">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#e23d28]">
            Verified feedback
          </p>
          <h2
            id="reviews-heading"
            className="mt-1 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl"
          >
            Customer Reviews
          </h2>
        </div>

        <p className="text-sm text-stone-500" aria-live="polite">
          {loading
            ? "Loading reviews..."
            : errorMessage
              ? "Reviews unavailable"
              : `${summary.reviewCount} ${
                  summary.reviewCount === 1 ? "review" : "reviews"
                }`}
        </p>
      </div>

      <RatingSummaryCard
        summary={summary}
        selectedRating={filters.rating}
        onSelectRating={(nextRating) =>
          setFilters((prev) => ({ ...prev, rating: nextRating, page: 1 }))
        }
      />

      <div className="my-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-100 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { value: "all", label: "All Ratings" },
            { value: "5", label: "5 ★" },
            { value: "4", label: "4 ★" },
            { value: "3", label: "3 ★" },
            { value: "2", label: "2 ★" },
            { value: "1", label: "1 ★" },
          ].map((option) => {
            const active = filters.rating === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  setFilters((prev) => ({
                    ...prev,
                    rating: option.value,
                    page: 1,
                  }))
                }
                className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                  active
                    ? "border-[#e23d28] bg-[#fff0e8] text-[#c83120]"
                    : "border-stone-200 bg-white text-stone-700 hover:border-orange-200"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3.5 py-1.5 text-xs text-stone-700 sm:text-sm">
            <FiArrowDown className="text-[#e23d28]" aria-hidden="true" />
            <span className="sr-only">Sort reviews</span>
            <select
              aria-label="Sort reviews"
              value={filters.sort}
              onChange={(event) =>
                setFilters((prev) => ({
                  ...prev,
                  sort: event.target.value,
                  page: 1,
                }))
              }
              className="cursor-pointer bg-transparent font-medium outline-none"
            >
              <option value="newest">Newest First</option>
              <option value="highest">Highest Rated</option>
              <option value="lowest">Lowest Rated</option>
            </select>
          </label>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_FILTERS)}
              className="cursor-pointer text-xs font-semibold text-[#e23d28] hover:underline sm:text-sm"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <ReviewsSkeleton />
      ) : errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-100 bg-white px-6 py-10 text-center"
        >
          <h3 className="text-lg font-bold text-stone-800">
            Reviews couldn&apos;t load
          </h3>
          <p className="mt-2 text-sm text-stone-500">{errorMessage}</p>
          <button
            type="button"
            onClick={() => setRetryCount((c) => c + 1)}
            className="mt-4 cursor-pointer rounded-full bg-[#e23d28] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#c83120]"
          >
            Retry reviews
          </button>
        </div>
      ) : reviews.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-orange-200 bg-white px-6 py-12 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#fff4ee] text-[#e23d28]">
            <FiMessageSquare size={22} />
          </span>
          <h3 className="mt-3 text-lg font-bold text-stone-800">
            {filters.rating !== "all"
              ? `No ${filters.rating}-star reviews yet`
              : "No customer reviews yet"}
          </h3>
          <p className="mt-1.5 text-sm text-stone-500">
            {filters.rating !== "all"
              ? "Try viewing all star ratings to read more customer feedback."
              : "Customers can share a rating once their order is delivered."}
          </p>
          {filters.rating !== "all" && (
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_FILTERS)}
              className="mt-4 cursor-pointer rounded-full bg-[#e23d28] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#c83120]"
            >
              Show all reviews
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="space-y-4">
            {reviews.map((review) => (
              <ReviewCard key={review._id} review={review} />
            ))}
          </div>

          <Pagination
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            onPageChange={(nextPage) =>
              setFilters((prev) => ({ ...prev, page: nextPage }))
            }
            disabled={loading}
            label="Reviews pagination"
          />
        </>
      )}
    </section>
  );
}

export default RestaurantReviewsSection;
