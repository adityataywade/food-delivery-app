import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link, Navigate } from "react-router-dom";
import { FiEdit2, FiMessageSquare, FiStar, FiTrash2 } from "react-icons/fi";
import { ClipLoader } from "react-spinners";
import {
  deleteReviewById,
  fetchMyReviews,
  updateReviewById,
} from "../api/reviewApi";
import ConfirmDialog from "../components/ConfirmDialog";
import ImageWithFallback from "../components/ImageWithFallback";
import Navbar from "../components/Navbar";
import Pagination from "../components/Pagination";
import ReviewCard from "../components/reviews/ReviewCard";
import ReviewForm from "../components/reviews/ReviewForm";
import { useSocketEvents } from "../hooks/useSocketEvents";

function MyReviews() {
  const { userData, authLoading } = useSelector((state) => state.user);

  const [reviews, setReviews] = useState([]);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    limit: 10,
    totalReviews: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const [editingReviewId, setEditingReviewId] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const isCustomer = userData?.role === "user";

  useEffect(() => {
    if (!userData?._id || !isCustomer) return undefined;
    const controller = new AbortController();

    const loadMyReviews = async () => {
      setLoading(true);
      setErrorMessage("");
      try {
        const res = await fetchMyReviews(
          { page, limit: 10 },
          { signal: controller.signal }
        );
        if (!controller.signal.aborted) {
          setReviews(res.reviews);
          setPagination(res.pagination);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setErrorMessage(
            error.response?.data?.message ||
              error.message ||
              "Unable to load your reviews."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadMyReviews();
    return () => controller.abort();
  }, [userData?._id, isCustomer, page, retryCount]);

  useSocketEvents(
    {
      "review:updated": (payload) => {
        const updated = payload?.review;
        if (!updated?._id) return;
        setReviews((prev) =>
          prev.map((item) =>
            item._id === updated._id
              ? {
                  ...item,
                  ...updated,
                  restaurant: item.restaurant,
                  order: item.order,
                }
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
        if (!payload?.reviewId) return;
        setReviews((prev) =>
          prev.filter((item) => item._id !== payload.reviewId)
        );
      },
    },
    {
      enabled: Boolean(userData?._id && isCustomer),
      onReconnect: () => setRetryCount((c) => c + 1),
    }
  );

  if (!authLoading && !userData) {
    return <Navigate to="/signin" replace />;
  }

  const handleSaveEdit = async (reviewId, { rating, comment }) => {
    setSavingEdit(true);
    setEditError("");
    setSuccessMessage("");
    try {
      const res = await updateReviewById(reviewId, { rating, comment });
      setReviews((prev) =>
        prev.map((item) =>
          item._id === reviewId
            ? {
                ...item,
                ...res.review,
                restaurant: item.restaurant,
                order: item.order,
              }
            : item
        )
      );
      setEditingReviewId(null);
      setSuccessMessage(res.message || "Review updated successfully.");
    } catch (error) {
      setEditError(
        error.response?.data?.message ||
          error.message ||
          "Unable to update review."
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?._id) return;
    setDeleting(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const res = await deleteReviewById(deleteTarget._id);
      setDeleteTarget(null);
      setSuccessMessage(res.message || "Review deleted successfully.");
      if (reviews.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        setRetryCount((c) => c + 1);
      }
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
          error.message ||
          "Unable to delete review."
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fffaf7] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#e23d28]">
              Customer feedback
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-stone-900 sm:text-3xl">
              My Reviews
            </h1>
          </div>
          <Link
            to="/orders"
            className="rounded-full border border-orange-200 bg-white px-4 py-2 text-sm font-semibold text-stone-700 transition hover:border-[#e23d28] hover:text-[#e23d28]"
          >
            Back to My Orders
          </Link>
        </div>

        {successMessage && (
          <p
            role="status"
            className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            {successMessage}
          </p>
        )}

        {authLoading ? (
          <div
            className="rounded-3xl border border-orange-100 bg-white px-6 py-14 text-center"
            role="status"
          >
            <ClipLoader size={28} color="#e23d28" />
            <p className="mt-3 text-sm text-stone-500">Loading session...</p>
          </div>
        ) : !isCustomer ? (
          <div className="rounded-3xl border border-orange-100 bg-white px-6 py-12 text-center">
            <h2 className="text-xl font-bold text-stone-900">
              Customer Account Required
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-stone-600">
              Only customer accounts can write and manage order reviews.
            </p>
            <Link
              to={userData?.role === "owner" ? "/owner/reviews" : "/"}
              className="mt-5 inline-block rounded-full bg-[#e23d28] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#c83120]"
            >
              {userData?.role === "owner"
                ? "Go to Owner Reviews"
                : "Return Home"}
            </Link>
          </div>
        ) : loading ? (
          <div
            className="rounded-3xl border border-orange-100 bg-white px-6 py-14 text-center"
            role="status"
          >
            <ClipLoader size={28} color="#e23d28" />
            <p className="mt-3 text-sm text-stone-500">
              Loading your reviews...
            </p>
          </div>
        ) : errorMessage ? (
          <div
            role="alert"
            className="rounded-3xl border border-red-200 bg-white px-6 py-12 text-center"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Could not load your reviews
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
        ) : reviews.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-orange-200 bg-white px-6 py-16 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#fff4ee] text-[#e23d28]">
              <FiMessageSquare size={28} />
            </span>
            <h2 className="mt-4 text-xl font-bold text-stone-900">
              You haven&apos;t reviewed any orders yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-stone-500">
              Once an order is delivered, open it from My Orders to rate your
              meal and share feedback.
            </p>
            <Link
              to="/orders"
              className="mt-6 inline-block rounded-full bg-[#e23d28] px-6 py-2.5 text-sm font-semibold text-white"
            >
              View delivered orders
            </Link>
          </div>
        ) : (
          <>
            <div className="space-y-4">
              {reviews.map((review) => {
                const restaurant =
                  typeof review.restaurant === "object"
                    ? review.restaurant
                    : null;
                const orderObj =
                  typeof review.order === "object" ? review.order : null;
                const restaurantId = restaurant?._id || review.restaurant;
                const orderId = orderObj?._id || review.order;
                const isEditing = editingReviewId === review._id;

                return (
                  <div key={review._id} className="space-y-3">
                    {isEditing ? (
                      <div className="rounded-2xl border border-orange-200 bg-white p-5 shadow-sm">
                        <div className="mb-4 flex items-center justify-between border-b border-orange-100 pb-3">
                          <div className="flex items-center gap-3">
                            <FiStar className="text-[#e23d28]" />
                            <h2 className="font-bold text-stone-900">
                              Editing review for{" "}
                              {restaurant?.name || "Restaurant"}
                            </h2>
                          </div>
                        </div>
                        <ReviewForm
                          initialRating={review.rating}
                          initialComment={review.comment}
                          submitLabel="Save Changes"
                          submittingLabel="Saving..."
                          onSubmit={(payload) =>
                            handleSaveEdit(review._id, payload)
                          }
                          onCancel={() => {
                            setEditingReviewId(null);
                            setEditError("");
                          }}
                          submitting={savingEdit}
                          serverError={editError}
                        />
                      </div>
                    ) : (
                      <ReviewCard
                        review={review}
                        subtitle={
                          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                            {restaurant?.name ? (
                              <Link
                                to={`/restaurant/${restaurantId}`}
                                className="inline-flex items-center gap-2 font-bold text-[#e23d28] hover:underline"
                              >
                                {restaurant.image && (
                                  <ImageWithFallback
                                    src={restaurant.image}
                                    alt={restaurant.name}
                                    className="h-5 w-5 rounded-full object-cover"
                                  />
                                )}
                                {restaurant.name}
                              </Link>
                            ) : null}
                            {orderId && (
                              <Link
                                to={`/orders/${orderId}`}
                                className="font-semibold text-stone-500 hover:text-stone-800 hover:underline"
                              >
                                {orderObj?.orderNumber || "View order"}
                              </Link>
                            )}
                          </div>
                        }
                        footer={
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingReviewId(review._id);
                                setEditError("");
                                setSuccessMessage("");
                              }}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-orange-200 bg-white px-4 py-1.5 text-xs font-semibold text-stone-700 transition hover:border-[#e23d28] hover:text-[#e23d28]"
                            >
                              <FiEdit2 size={13} aria-hidden="true" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteTarget(review);
                                setSuccessMessage("");
                              }}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-rose-200 bg-white px-4 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                            >
                              <FiTrash2 size={13} aria-hidden="true" />
                              Delete
                            </button>
                          </div>
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>

            <Pagination
              currentPage={pagination.currentPage}
              totalPages={pagination.totalPages}
              onPageChange={setPage}
              disabled={loading}
              label="My reviews pagination"
            />
          </>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this review?"
        message="This action permanently removes your rating and review for this order."
        confirmLabel="Delete Review"
        cancelLabel="Keep Review"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}

export default MyReviews;
