import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { useSelector } from "react-redux";
import { Link, Navigate, useParams } from "react-router-dom";
import { FiArrowLeft, FiMapPin, FiRefreshCw } from "react-icons/fi";
import { ClipLoader } from "react-spinners";
import { cancelOrderById, fetchOrderById } from "../api/orderApi";
import ConfirmDialog from "../components/ConfirmDialog";
import ImageWithFallback from "../components/ImageWithFallback";
import Navbar from "../components/Navbar";
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  formatCurrency,
  formatOrderDate,
} from "../utils/orderFormatting";

const CANCELLABLE_STATUSES = new Set(["pending_payment", "placed", "confirmed"]);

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
    </div>
  );
}

export default OrderDetails;
