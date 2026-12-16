import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { useSelector } from "react-redux";
import { Link, Navigate, useParams } from "react-router-dom";
import {
  FiArrowLeft,
  FiEdit2,
  FiMapPin,
  FiPhone,
  FiRefreshCw,
  FiStar,
  FiTrash2,
  FiTruck,
} from "react-icons/fi";
import { ClipLoader } from "react-spinners";
import { cancelOrderById, fetchOrderById } from "../api/orderApi";
import {
  createOrderReview,
  deleteReviewById,
  fetchOrderReviewStatus,
  updateReviewById,
} from "../api/reviewApi";
import ConfirmDialog from "../components/ConfirmDialog";
import ImageWithFallback from "../components/ImageWithFallback";
import Navbar from "../components/Navbar";
import ReviewCard from "../components/reviews/ReviewCard";
import ReviewForm from "../components/reviews/ReviewForm";
import { useSocketEvents } from "../hooks/useSocketEvents";
import { joinOrderRoom } from "../socket/socketClient";
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  formatCurrency,
  formatOrderDate,
} from "../utils/orderFormatting";

const CANCELLABLE_STATUSES = new Set(["pending_payment", "placed", "confirmed"]);
const TRACKING_STAGES = [
  { key: "placed", label: "Placed" },
  { key: "confirmed", label: "Confirmed" },
  { key: "preparing", label: "Preparing" },
  { key: "ready", label: "Ready" },
  { key: "picked_up", label: "Out for Delivery" },
  { key: "delivered", label: "Delivered" },
];
const STAGE_RANK = {
  placed: 0,
  confirmed: 1,
  preparing: 2,
  ready: 3,
  picked_up: 4,
  delivered: 5,
};

function OrderDetails() {
  const { orderId } = useParams();
  const { userData, authLoading } = useSelector((state) => state.user);

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [refreshCount, setRefreshCount] = useState(0);
  const [cancelError, setCancelError] = useState("");
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const [reviewState, setReviewState] = useState({
    loading: false,
    error: "",
    eligible: false,
    review: null,
  });
  const [reviewRefreshKey, setReviewRefreshKey] = useState(0);
  const [isEditingReview, setIsEditingReview] = useState(false);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewFormError, setReviewFormError] = useState("");
  const [reviewSuccessMessage, setReviewSuccessMessage] = useState("");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingReview, setDeletingReview] = useState(false);

  useEffect(() => {
    if (!userData?._id) return;
    const controller = new AbortController();

    const loadOrder = async () => {
      setLoading(true);
      setErrorMessage("");
      setNotFound(false);

      try {
        const fetched = await fetchOrderById(orderId, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setOrder(fetched);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (isAxiosError(error) && error.response?.status === 404) {
          setNotFound(true);
        } else {
          setErrorMessage(
            error.response?.data?.message ||
              error.message ||
              "Unable to load order details."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadOrder();
    return () => controller.abort();
  }, [userData?._id, orderId, refreshCount]);

  useEffect(() => {
    if (!userData?._id || !orderId) return undefined;
    return joinOrderRoom(orderId);
  }, [userData?._id, orderId]);

  const applyLiveOrderUpdate = (incoming) => {
    if (!incoming?._id || String(incoming._id) !== String(orderId)) return;
    setOrder((prev) => (prev ? { ...prev, ...incoming } : incoming));
  };

  useSocketEvents(
    {
      "order:statusUpdated": (payload) => applyLiveOrderUpdate(payload?.order),
      "order:assigned": (payload) => applyLiveOrderUpdate(payload?.order),
      "order:pickedUp": (payload) => applyLiveOrderUpdate(payload?.order),
      "order:delivered": (payload) => applyLiveOrderUpdate(payload?.order),
      "review:ownerReplied": (payload) => {
        const updatedReview = payload?.review;
        if (!updatedReview?._id) return;
        setReviewState((prev) =>
          prev.review && String(prev.review._id) === String(updatedReview._id)
            ? {
                ...prev,
                review: {
                  ...prev.review,
                  ownerReply: updatedReview.ownerReply || prev.review.ownerReply,
                },
              }
            : prev
        );
      },
    },
    {
      enabled: Boolean(userData?._id && orderId),
      onReconnect: () => {
        setRefreshCount((c) => c + 1);
        setReviewRefreshKey((k) => k + 1);
      },
    }
  );

  useEffect(() => {
    if (
      !userData?._id ||
      userData?.role !== "user" ||
      order?.orderStatus !== "delivered"
    ) {
      return undefined;
    }

    const controller = new AbortController();
    const loadOrderReview = async () => {
      setReviewState((prev) => ({ ...prev, loading: true, error: "" }));
      try {
        const res = await fetchOrderReviewStatus(order._id, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setReviewState({
            loading: false,
            error: "",
            eligible: res.eligible,
            review: res.review,
          });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setReviewState((prev) => ({
            ...prev,
            loading: false,
            error:
              error.response?.data?.message ||
              error.message ||
              "Unable to check review status.",
          }));
        }
      }
    };

    loadOrderReview();
    return () => controller.abort();
  }, [userData?._id, userData?.role, order?._id, order?.orderStatus, reviewRefreshKey]);

  const handleCreateReview = async ({ rating, comment }) => {
    setReviewSubmitting(true);
    setReviewFormError("");
    setReviewSuccessMessage("");
    try {
      const res = await createOrderReview({
        orderId: order._id,
        rating,
        comment,
      });
      setReviewState({
        loading: false,
        error: "",
        eligible: false,
        review: res.review,
      });
      setReviewSuccessMessage(
        res.message || "Thank you! Your review has been published."
      );
    } catch (error) {
      setReviewFormError(
        error.response?.data?.message ||
          error.message ||
          "Unable to submit review."
      );
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleUpdateReview = async ({ rating, comment }) => {
    if (!reviewState.review?._id) return;
    setReviewSubmitting(true);
    setReviewFormError("");
    setReviewSuccessMessage("");
    try {
      const res = await updateReviewById(reviewState.review._id, {
        rating,
        comment,
      });
      setReviewState({
        loading: false,
        error: "",
        eligible: false,
        review: res.review,
      });
      setIsEditingReview(false);
      setReviewSuccessMessage(res.message || "Review updated successfully.");
    } catch (error) {
      setReviewFormError(
        error.response?.data?.message ||
          error.message ||
          "Unable to update review."
      );
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleConfirmDeleteReview = async () => {
    if (!reviewState.review?._id) return;
    setDeletingReview(true);
    setReviewFormError("");
    setReviewSuccessMessage("");
    try {
      const res = await deleteReviewById(reviewState.review._id);
      setReviewState({
        loading: false,
        error: "",
        eligible: true,
        review: null,
      });
      setIsEditingReview(false);
      setDeleteDialogOpen(false);
      setReviewSuccessMessage(res.message || "Review deleted successfully.");
    } catch (error) {
      setReviewFormError(
        error.response?.data?.message ||
          error.message ||
          "Unable to delete review."
      );
    } finally {
      setDeletingReview(false);
    }
  };

  if (!authLoading && !userData) {
    return <Navigate to="/signin" replace />;
  }

  const handleConfirmCancel = async () => {
    setCancelError("");
    setCancelling(true);
    try {
      const res = await cancelOrderById(orderId, "Cancelled by customer");
      if (res?.order) {
        setOrder(res.order);
      }
      setCancelDialogOpen(false);
    } catch (error) {
      setCancelError(
        error.response?.data?.message ||
          error.message ||
          "Unable to cancel order."
      );
    } finally {
      setCancelling(false);
    }
  };

  const statusMeta = ORDER_STATUS_META[order?.orderStatus] || {
    label: order?.orderStatus || "",
    badgeClass: "bg-stone-100 text-stone-800",
  };
  const paymentMeta = PAYMENT_STATUS_META[order?.payment?.status] || {
    label: order?.payment?.status || "",
    badgeClass: "bg-stone-100 text-stone-800",
  };
  const canCancel = Boolean(order && CANCELLABLE_STATUSES.has(order.orderStatus));

  return (
    <div className="min-h-screen bg-[#fffaf7] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/orders"
            className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-[#e23d28] transition hover:bg-orange-50"
          >
            <FiArrowLeft aria-hidden="true" />
            Back to My Orders
          </Link>

          {order && (
            <button
              type="button"
              onClick={() => setRefreshCount((c) => c + 1)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-orange-200 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:border-[#e23d28] hover:text-[#e23d28]"
            >
              <FiRefreshCw size={13} />
              Refresh status
            </button>
          )}
        </div>

        {authLoading || loading ? (
          <div
            className="rounded-3xl border border-orange-100 bg-white px-6 py-16 text-center"
            role="status"
          >
            <ClipLoader size={28} color="#e23d28" />
            <p className="mt-3 text-sm text-stone-500">
              Loading order details...
            </p>
          </div>
        ) : notFound ? (
          <div className="rounded-3xl border border-dashed border-orange-200 bg-white px-6 py-16 text-center">
            <h1 className="text-2xl font-bold text-stone-900">Order not found</h1>
            <p className="mt-2 text-sm text-stone-500">
              This order does not exist or belongs to another account.
            </p>
          </div>
        ) : errorMessage ? (
          <div
            role="alert"
            className="rounded-3xl border border-red-200 bg-white px-6 py-12 text-center"
          >
            <h1 className="text-xl font-bold text-stone-900">
              Unable to load order
            </h1>
            <p className="mt-2 text-sm text-stone-600">{errorMessage}</p>
            <button
              type="button"
              onClick={() => setRefreshCount((c) => c + 1)}
              className="mt-5 cursor-pointer rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Try again
            </button>
          </div>
        ) : order ? (
          <div className="space-y-6">
            {cancelError && (
              <p
                role="alert"
                className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {cancelError}
              </p>
            )}

            {/* Header */}
            <section className="rounded-3xl border border-orange-100 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#e23d28]">
                    {order.orderNumber}
                  </p>
                  <h1 className="mt-1 text-2xl font-black text-stone-900">
                    {order.restaurantSnapshot?.name || "Restaurant"}
                  </h1>
                  <p className="mt-1 text-sm text-stone-500">
                    Placed on {formatOrderDate(order.createdAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </span>
                  <span
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${paymentMeta.badgeClass}`}
                  >
                    {order.payment?.method === "cod" ? "COD" : "Razorpay"} ·{" "}
                    {paymentMeta.label}
                  </span>
                </div>
              </div>

              {order.payment?.razorpayPaymentId && (
                <p className="mt-3 text-xs text-stone-500">
                  Payment Ref: {order.payment.razorpayPaymentId}
                </p>
              )}

              {order.orderStatus === "cancelled" && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                  Cancelled on {formatOrderDate(order.cancelledAt)}
                  {order.cancellationReason
                    ? ` · Reason: ${order.cancellationReason}`
                    : ""}
                  {order.payment?.refundRequired
                    ? " · Paid amount eligible for refund."
                    : ""}
                </div>
              )}

              {canCancel && (
                <div className="mt-5 border-t border-orange-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setCancelDialogOpen(true)}
                    className="cursor-pointer rounded-full border border-rose-300 px-5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-50"
                  >
                    Cancel Order
                  </button>
                </div>
              )}
            </section>

            {/* Delivery Progress & Assigned Partner */}
            {order.orderStatus !== "pending_payment" &&
              order.orderStatus !== "cancelled" && (
                <section
                  aria-label="Delivery progress and partner details"
                  className="rounded-3xl border border-orange-100 bg-white p-6 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
                      <FiTruck className="text-[#e23d28]" />
                      Delivery Tracking
                    </h2>
                    {order.deliveryTiming?.deliveredAt ? (
                      <span className="text-xs font-semibold text-emerald-700">
                        Delivered on{" "}
                        {formatOrderDate(order.deliveryTiming.deliveredAt)}
                      </span>
                    ) : order.deliveryTiming?.pickedUpAt ? (
                      <span className="text-xs font-semibold text-purple-700">
                        Picked up at{" "}
                        {formatOrderDate(order.deliveryTiming.pickedUpAt)}
                      </span>
                    ) : null}
                  </div>

                  <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-6">
                    {TRACKING_STAGES.map((stage, idx) => {
                      const currentIdx = STAGE_RANK[order.orderStatus] ?? -1;
                      const reached = idx <= currentIdx;
                      return (
                        <li
                          key={stage.key}
                          className={`rounded-xl border px-3 py-2 text-center text-xs font-bold ${
                            reached
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-stone-200 bg-stone-50 text-stone-400"
                          }`}
                        >
                          {stage.label}
                        </li>
                      );
                    })}
                  </ol>

                  <div className="mt-4 rounded-2xl border border-orange-100 bg-[#fffaf7] p-4 text-sm">
                    {order.deliveryPartnerSnapshot?.fullName ? (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                            Assigned Delivery Partner
                          </p>
                          <p className="mt-0.5 font-bold text-stone-900">
                            {order.deliveryPartnerSnapshot.fullName}
                            {order.deliveryPartnerSnapshot.vehicleType
                              ? ` · ${order.deliveryPartnerSnapshot.vehicleType}`
                              : ""}
                          </p>
                          {order.deliveryTiming?.assignedAt ? (
                            <p className="mt-0.5 text-xs text-stone-500">
                              Assigned at{" "}
                              {formatOrderDate(order.deliveryTiming.assignedAt)}
                            </p>
                          ) : null}
                        </div>
                        {order.deliveryPartnerSnapshot.mobile ? (
                          <p className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-stone-800 shadow-2xs">
                            <FiPhone className="text-[#e23d28]" />
                            {order.deliveryPartnerSnapshot.mobile}
                          </p>
                        ) : null}
                      </div>
                    ) : order.orderStatus !== "delivered" ? (
                      <p className="text-xs font-semibold text-stone-600">
                        Finding delivery partner... You will see partner details
                        here once assigned.
                      </p>
                    ) : (
                      <p className="text-xs text-stone-500">
                        Delivery completed.
                      </p>
                    )}
                  </div>
                </section>
              )}

            {/* Items & Bill + Address */}
            <div className="grid gap-6 md:grid-cols-3">
              <section className="rounded-3xl border border-orange-100 bg-white p-6 shadow-sm md:col-span-2">
                <h2 className="text-lg font-bold text-stone-900">
                  Order Items
                </h2>
                <ul className="mt-4 divide-y divide-orange-100">
                  {(order.items || []).map((item, idx) => (
                    <li
                      key={`${item.food || item.name}-${idx}`}
                      className="flex items-center justify-between gap-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <ImageWithFallback
                          src={item.image}
                          alt={item.name}
                          className="h-12 w-12 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-stone-900">
                            {item.name}
                          </p>
                          <p className="text-xs text-stone-500">
                            {formatCurrency(item.unitPrice)} × {item.quantity}
                          </p>
                        </div>
                      </div>
                      <p className="shrink-0 text-sm font-bold text-stone-900">
                        {formatCurrency(item.lineTotal)}
                      </p>
                    </li>
                  ))}
                </ul>

                <h3 className="mt-6 border-t border-orange-100 pt-4 text-sm font-bold text-stone-900">
                  Bill Breakdown
                </h3>
                <dl className="mt-3 space-y-2 text-sm text-stone-600">
                  <div className="flex justify-between">
                    <dt>Item Total</dt>
                    <dd>{formatCurrency(order.bill?.itemTotal)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Delivery Fee</dt>
                    <dd>
                      {order.bill?.deliveryFee === 0
                        ? "FREE"
                        : formatCurrency(order.bill?.deliveryFee)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Platform Fee</dt>
                    <dd>{formatCurrency(order.bill?.platformFee)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>Taxes &amp; GST</dt>
                    <dd>{formatCurrency(order.bill?.tax)}</dd>
                  </div>
                  {order.bill?.discount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <dt>Discount</dt>
                      <dd>-{formatCurrency(order.bill.discount)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-orange-100 pt-3 text-base font-black text-stone-900">
                    <dt>Grand Total</dt>
                    <dd>{formatCurrency(order.bill?.grandTotal)}</dd>
                  </div>
                </dl>
              </section>

              <aside className="h-fit rounded-3xl border border-orange-100 bg-white p-6 shadow-sm">
                <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
                  <FiMapPin className="text-[#e23d28]" />
                  Delivery Address
                </h2>
                {order.deliveryAddress && (
                  <div className="mt-3 text-sm leading-6 text-stone-600">
                    <p className="font-bold text-stone-900">
                      {order.deliveryAddress.fullName} (
                      {order.deliveryAddress.label})
                    </p>
                    <p className="mt-1">
                      {order.deliveryAddress.houseNumber},{" "}
                      {order.deliveryAddress.street}
                      {order.deliveryAddress.landmark
                        ? `, ${order.deliveryAddress.landmark}`
                        : ""}
                      , {order.deliveryAddress.area},{" "}
                      {order.deliveryAddress.city},{" "}
                      {order.deliveryAddress.state} -{" "}
                      {order.deliveryAddress.pincode}
                    </p>
                    <p className="mt-1 text-xs font-medium text-stone-500">
                      Mobile: {order.deliveryAddress.mobile}
                    </p>
                  </div>
                )}
              </aside>
            </div>

            {order.orderStatus === "delivered" && userData?.role === "user" && (
              <section
                aria-labelledby="order-review-heading"
                className="rounded-3xl border border-orange-100 bg-white p-6 shadow-sm"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2
                      id="order-review-heading"
                      className="flex items-center gap-2 text-lg font-bold text-stone-900"
                    >
                      <FiStar className="text-[#e23d28]" aria-hidden="true" />
                      Your Order Review
                    </h2>
                    <p className="mt-1 text-xs text-stone-500">
                      Share your experience with{" "}
                      {order.restaurantSnapshot?.name || "this restaurant"}.
                    </p>
                  </div>
                  <Link
                    to="/reviews"
                    className="text-xs font-semibold text-[#e23d28] hover:underline"
                  >
                    Manage all my reviews
                  </Link>
                </div>

                {reviewSuccessMessage && (
                  <p
                    role="status"
                    className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800"
                  >
                    {reviewSuccessMessage}
                  </p>
                )}

                {reviewState.loading ? (
                  <div
                    role="status"
                    className="flex items-center gap-3 py-4 text-sm text-stone-500"
                  >
                    <ClipLoader size={18} color="#e23d28" />
                    Checking review status...
                  </div>
                ) : reviewState.error ? (
                  <div
                    role="alert"
                    className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                  >
                    <p>{reviewState.error}</p>
                    <button
                      type="button"
                      onClick={() => setReviewRefreshKey((k) => k + 1)}
                      className="mt-2 cursor-pointer text-xs font-bold underline"
                    >
                      Retry
                    </button>
                  </div>
                ) : reviewState.review && !isEditingReview ? (
                  <ReviewCard
                    review={reviewState.review}
                    footer={
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setReviewFormError("");
                            setReviewSuccessMessage("");
                            setIsEditingReview(true);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-orange-200 bg-white px-4 py-1.5 text-xs font-semibold text-stone-700 transition hover:border-[#e23d28] hover:text-[#e23d28]"
                        >
                          <FiEdit2 size={13} aria-hidden="true" />
                          Edit Review
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewFormError("");
                            setReviewSuccessMessage("");
                            setDeleteDialogOpen(true);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-rose-200 bg-white px-4 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
                        >
                          <FiTrash2 size={13} aria-hidden="true" />
                          Delete Review
                        </button>
                      </div>
                    }
                  />
                ) : reviewState.review && isEditingReview ? (
                  <ReviewForm
                    initialRating={reviewState.review.rating}
                    initialComment={reviewState.review.comment}
                    submitLabel="Save Review Changes"
                    submittingLabel="Saving..."
                    onSubmit={handleUpdateReview}
                    onCancel={() => {
                      setIsEditingReview(false);
                      setReviewFormError("");
                    }}
                    submitting={reviewSubmitting}
                    serverError={reviewFormError}
                  />
                ) : reviewState.eligible ? (
                  <ReviewForm
                    submitLabel="Submit Review"
                    submittingLabel="Submitting..."
                    onSubmit={handleCreateReview}
                    submitting={reviewSubmitting}
                    serverError={reviewFormError}
                  />
                ) : null}
              </section>
            )}
          </div>
        ) : null}
      </main>

      <ConfirmDialog
        open={cancelDialogOpen}
        title="Cancel this order?"
        message={`Are you sure you want to cancel order ${order?.orderNumber || ""}?`}
        confirmLabel="Yes, cancel order"
        cancelLabel="Keep order"
        destructive
        loading={cancelling}
        onConfirm={handleConfirmCancel}
        onCancel={() => !cancelling && setCancelDialogOpen(false)}
      />

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete this review?"
        message="This will remove your rating and feedback for this order."
        confirmLabel="Delete Review"
        cancelLabel="Keep Review"
        destructive
        loading={deletingReview}
        onConfirm={handleConfirmDeleteReview}
        onCancel={() => !deletingReview && setDeleteDialogOpen(false)}
      />
    </div>
  );
}

export default OrderDetails;
