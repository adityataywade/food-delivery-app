import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { Link } from "react-router-dom";
import { FiCornerDownRight, FiMessageSquare } from "react-icons/fi";
import { ClipLoader } from "react-spinners";
import { fetchOwnerReviews, replyToOwnerReview } from "../../api/ownerApi";
import Navbar from "../../components/Navbar";
import OwnerNav from "../../components/OwnerNav";
import Pagination from "../../components/Pagination";
import RatingSummaryCard from "../../components/reviews/RatingSummaryCard";
import ReviewCard from "../../components/reviews/ReviewCard";
import { useSocketEvents } from "../../hooks/useSocketEvents";

const PAGE_SIZE = 10;
const MIN_REPLY_LEN = 2;
const MAX_REPLY_LEN = 600;

const DEFAULT_FILTERS = {
  rating: "all",
  replied: "all",
  page: 1,
};

function OwnerReviews() {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [summary, setSummary] = useState({
    averageRating: 0,
    reviewCount: 0,
    distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  });
  const [reviews, setReviews] = useState([]);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    limit: PAGE_SIZE,
    totalReviews: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  });

  const [loading, setLoading] = useState(true);
  const [noRestaurant, setNoRestaurant] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const [activeReplyId, setActiveReplyId] = useState(null);
  const [replyText, setReplyText] = useState("");
  const [replyError, setReplyError] = useState("");
  const [savingReply, setSavingReply] = useState(false);

  const requestIdRef = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++requestIdRef.current;

    const loadOwnerReviews = async () => {
      setLoading(true);
      setErrorMessage("");
      setNoRestaurant(false);

      try {
        const res = await fetchOwnerReviews(
          {
            page: filters.page,
            limit: PAGE_SIZE,
            rating: filters.rating,
            replied: filters.replied,
          },
          { signal: controller.signal }
        );

        if (controller.signal.aborted || requestId !== requestIdRef.current) {
          return;
        }

        setSummary(res.summary);
        setReviews(res.reviews);
        setPagination(res.pagination);
      } catch (error) {
        if (controller.signal.aborted || requestId !== requestIdRef.current) {
          return;
        }
        if (isAxiosError(error) && error.response?.status === 404) {
          setNoRestaurant(true);
        } else {
          setErrorMessage(
            error.response?.data?.message ||
              error.message ||
              "Unable to load customer reviews."
          );
        }
      } finally {
        if (!controller.signal.aborted && requestId === requestIdRef.current) {
          setLoading(false);
        }
      }
    };

    loadOwnerReviews();
    return () => controller.abort();
  }, [filters, retryCount]);

  useSocketEvents(
    {
      "review:created": (payload) => {
        if (payload?.summary) setSummary(payload.summary);
        const created = payload?.review;
        if (!created?._id) return;
        const matchesRating =
          filters.rating === "all" || String(created.rating) === filters.rating;
        const matchesReplied =
          filters.replied === "all" || filters.replied === "false";
        if (matchesRating && matchesReplied && filters.page === 1) {
          setReviews((prev) =>
            prev.some((r) => r._id === created._id) ? prev : [created, ...prev]
          );
        } else {
          setRetryCount((c) => c + 1);
        }
      },
      "review:updated": (payload) => {
        if (payload?.summary) setSummary(payload.summary);
        const updated = payload?.review;
        if (!updated?._id) return;
        setReviews((prev) =>
          prev.map((item) =>
            item._id === updated._id
              ? { ...item, ...updated, order: item.order }
              : item
          )
        );
      },
      "review:ownerReplied": (payload) => {
        const updated = payload?.review;
        if (!updated?._id) return;
        setReviews((prev) =>
          prev.map((item) =>
            item._id === updated._id
              ? { ...item, ownerReply: updated.ownerReply }
              : item
          )
        );
      },
      "review:deleted": (payload) => {
        if (payload?.summary) setSummary(payload.summary);
        if (!payload?.reviewId) return;
        setReviews((prev) =>
          prev.filter((item) => item._id !== payload.reviewId)
        );
      },
    },
    {
      enabled: !noRestaurant,
      onReconnect: () => setRetryCount((c) => c + 1),
    }
  );

  const openReplyEditor = (review) => {
    setActiveReplyId(review._id);
    setReplyText(review.ownerReply?.comment || "");
    setReplyError("");
    setSuccessMessage("");
  };

  const closeReplyEditor = () => {
    if (savingReply) return;
    setActiveReplyId(null);
    setReplyText("");
    setReplyError("");
  };

  const handleSaveReply = async (event, reviewId) => {
    event.preventDefault();
    setReplyError("");
    setSuccessMessage("");

    const trimmed = replyText.trim();
    if (trimmed.length < MIN_REPLY_LEN || trimmed.length > MAX_REPLY_LEN) {
      setReplyError(
        `Reply must be between ${MIN_REPLY_LEN} and ${MAX_REPLY_LEN} characters.`
      );
      return;
    }

    setSavingReply(true);
    try {
      const res = await replyToOwnerReview(reviewId, trimmed);
      setReviews((prev) =>
        prev.map((item) =>
          item._id === reviewId
            ? { ...item, ownerReply: res.review?.ownerReply || item.ownerReply }
            : item
        )
      );
      setActiveReplyId(null);
      setReplyText("");
      setSuccessMessage(res.message || "Review reply saved successfully.");
    } catch (error) {
      setReplyError(
        error.response?.data?.message ||
          error.message ||
          "Unable to save reply."
      );
    } finally {
      setSavingReply(false);
    }
  };

  const hasActiveFilter =
    filters.rating !== "all" || filters.replied !== "all";

  return (
    <div className="min-h-screen bg-[#fffaf7] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#e23d28]">
            Partner workspace
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-stone-900 sm:text-3xl">
            Customer Reviews
          </h1>
        </div>

        <OwnerNav />

        {successMessage && (
          <p
            role="status"
            className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            {successMessage}
          </p>
        )}

        {loading && reviews.length === 0 && !noRestaurant && !errorMessage ? (
          <div
            className="rounded-3xl border border-orange-100 bg-white px-6 py-16 text-center"
            role="status"
          >
            <ClipLoader size={28} color="#e23d28" />
            <p className="mt-3 text-sm text-stone-500">
              Loading restaurant reviews...
            </p>
          </div>
        ) : noRestaurant ? (
          <div className="rounded-3xl border border-dashed border-orange-200 bg-white px-6 py-14 text-center">
            <h2 className="text-xl font-bold text-stone-900">
              No restaurant assigned yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-stone-500">
              Create your restaurant profile before viewing and responding to
              customer reviews.
            </p>
            <Link
              to="/owner/restaurant"
              className="mt-6 inline-block rounded-full bg-[#e23d28] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#c83120]"
            >
              Set up restaurant
            </Link>
          </div>
        ) : errorMessage ? (
          <div
            role="alert"
            className="rounded-3xl border border-red-200 bg-white px-6 py-12 text-center"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Could not load reviews
            </h2>
            <p className="mt-2 text-sm text-stone-600">{errorMessage}</p>
            <button
              type="button"
              onClick={() => setRetryCount((c) => c + 1)}
              className="mt-5 cursor-pointer rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Try again
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <RatingSummaryCard
              summary={summary}
              selectedRating={filters.rating}
              onSelectRating={(nextRating) =>
                setFilters((prev) => ({ ...prev, rating: nextRating, page: 1 }))
              }
            />

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-orange-100 bg-white p-4">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { value: "all", label: "All Reviews" },
                  { value: "false", label: "Needs Reply" },
                  { value: "true", label: "Replied" },
                ].map((tab) => {
                  const active = filters.replied === tab.value;
                  return (
                    <button
                      key={tab.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setFilters((prev) => ({
                          ...prev,
                          replied: tab.value,
                          page: 1,
                        }))
                      }
                      className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                        active
                          ? "border-[#e23d28] bg-[#fff0e8] text-[#c83120]"
                          : "border-stone-200 bg-white text-stone-700 hover:border-orange-200"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3.5 py-1.5 text-xs text-stone-700 sm:text-sm">
                  <span className="font-medium text-stone-500">Rating:</span>
                  <select
                    aria-label="Filter by star rating"
                    value={filters.rating}
                    onChange={(event) =>
                      setFilters((prev) => ({
                        ...prev,
                        rating: event.target.value,
                        page: 1,
                      }))
                    }
                    className="cursor-pointer bg-transparent font-semibold outline-none"
                  >
                    <option value="all">All Stars</option>
                    <option value="5">5 Stars</option>
                    <option value="4">4 Stars</option>
                    <option value="3">3 Stars</option>
                    <option value="2">2 Stars</option>
                    <option value="1">1 Star</option>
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
              <div
                className="rounded-3xl border border-orange-100 bg-white px-6 py-12 text-center"
                role="status"
              >
                <ClipLoader size={24} color="#e23d28" />
                <p className="mt-2 text-sm text-stone-500">
                  Updating reviews...
                </p>
              </div>
            ) : reviews.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-orange-200 bg-white px-6 py-14 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#fff4ee] text-[#e23d28]">
                  <FiMessageSquare size={24} />
                </span>
                <h2 className="mt-4 text-lg font-bold text-stone-900">
                  {hasActiveFilter
                    ? "No reviews match your filters"
                    : "No customer reviews yet"}
                </h2>
                <p className="mt-1.5 text-sm text-stone-500">
                  {hasActiveFilter
                    ? "Try switching filters to inspect all feedback."
                    : "Customer ratings and feedback on delivered orders will appear here."}
                </p>
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={() => setFilters(DEFAULT_FILTERS)}
                    className="mt-4 cursor-pointer rounded-full bg-[#e23d28] px-5 py-2 text-sm font-semibold text-white"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="space-y-4">
                  {reviews.map((review) => {
                    const orderObj =
                      typeof review.order === "object" ? review.order : null;
                    const orderId = orderObj?._id || review.order;
                    const isReplying = activeReplyId === review._id;

                    return (
                      <ReviewCard
                        key={review._id}
                        review={review}
                        subtitle={
                          orderId ? (
                            <Link
                              to={`/owner/orders/${orderId}`}
                              className="text-xs font-semibold text-[#e23d28] hover:underline"
                            >
                              {orderObj?.orderNumber || "View Order"}
                            </Link>
                          ) : null
                        }
                        footer={
                          isReplying ? (
                            <form
                              onSubmit={(event) =>
                                handleSaveReply(event, review._id)
                              }
                              className="space-y-3"
                              noValidate
                            >
                              <div className="flex items-center justify-between gap-2">
                                <label
                                  htmlFor={`owner-reply-${review._id}`}
                                  className="text-xs font-bold uppercase tracking-wider text-stone-600"
                                >
                                  Your Restaurant Reply
                                </label>
                                <span className="text-xs text-stone-400">
                                  {replyText.trim().length} / {MAX_REPLY_LEN}
                                </span>
                              </div>
                              <textarea
                                id={`owner-reply-${review._id}`}
                                rows={3}
                                maxLength={MAX_REPLY_LEN}
                                disabled={savingReply}
                                value={replyText}
                                onChange={(event) => {
                                  setReplyText(event.target.value);
                                  if (replyError) setReplyError("");
                                }}
                                placeholder="Thank your customer or address their feedback..."
                                className="w-full rounded-2xl border border-orange-200 bg-[#fffaf7] px-4 py-3 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#e23d28] focus:bg-white focus:outline-none disabled:opacity-60"
                              />
                              {replyError && (
                                <p
                                  role="alert"
                                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700"
                                >
                                  {replyError}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-3">
                                <button
                                  type="submit"
                                  disabled={savingReply}
                                  className="cursor-pointer rounded-full bg-[#e23d28] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#c83120] disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  {savingReply ? "Saving..." : "Save Reply"}
                                </button>
                                <button
                                  type="button"
                                  disabled={savingReply}
                                  onClick={closeReplyEditor}
                                  className="cursor-pointer rounded-full border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                                >
                                  Cancel
                                </button>
                              </div>
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openReplyEditor(review)}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-orange-200 bg-white px-4 py-1.5 text-xs font-semibold text-[#e23d28] transition hover:bg-[#fff4ee]"
                            >
                              <FiCornerDownRight size={13} aria-hidden="true" />
                              {review.ownerReply?.comment
                                ? "Edit Reply"
                                : "Reply to Review"}
                            </button>
                          )
                        }
                      />
                    );
                  })}
                </div>

                <Pagination
                  currentPage={pagination.currentPage}
                  totalPages={pagination.totalPages}
                  onPageChange={(nextPage) =>
                    setFilters((prev) => ({ ...prev, page: nextPage }))
                  }
                  disabled={loading}
                  label="Owner reviews pagination"
                />
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default OwnerReviews;
