import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ClipLoader } from "react-spinners";
import {
  fetchOwnerOrderById,
  updateOwnerOrderStatus,
} from "../../api/ownerApi";
import ImageWithFallback from "../../components/ImageWithFallback";
import Navbar from "../../components/Navbar";
import OwnerNav from "../../components/OwnerNav";
import { useSocketEvents } from "../../hooks/useSocketEvents";
import { joinOrderRoom } from "../../socket/socketClient";
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  formatCurrency,
  formatOrderDate,
} from "../../utils/orderFormatting";

const NEXT_STAGE = {
  placed: { status: "confirmed", label: "Accept Order" },
  confirmed: { status: "preparing", label: "Start Preparing" },
  preparing: { status: "ready", label: "Mark Ready" },
};

function OwnerOrderDetails() {
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [updating, setUpdating] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    const loadOrder = async () => {
      setLoading(true);
      setLoadError("");
      try {
        const data = await fetchOwnerOrderById(orderId, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setOrder(data);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(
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
  }, [orderId, refreshKey]);

  useEffect(() => {
    if (!orderId) return undefined;
    return joinOrderRoom(orderId);
  }, [orderId]);

  const applyLiveOrder = (incoming) => {
    if (!incoming?._id || String(incoming._id) !== String(orderId)) return;
    setOrder((prev) => (prev ? { ...prev, ...incoming } : incoming));
  };

  useSocketEvents(
    {
      "order:statusUpdated": (payload) => applyLiveOrder(payload?.order),
      "order:assigned": (payload) => applyLiveOrder(payload?.order),
      "order:pickedUp": (payload) => applyLiveOrder(payload?.order),
      "order:delivered": (payload) => applyLiveOrder(payload?.order),
    },
    {
      enabled: Boolean(orderId),
      onReconnect: () => setRefreshKey((k) => k + 1),
    }
  );

  const handleAdvanceStatus = async (nextStatus) => {
    if (!order || updating) return;
    setUpdating(true);
    setActionError("");
    setSuccessMessage("");

    try {
      const res = await updateOwnerOrderStatus(order._id, {
        status: nextStatus,
      });
      setOrder(res.order);
      setSuccessMessage(
        res.message || `Order ${order.orderNumber} updated to ${nextStatus}.`
      );
    } catch (error) {
      setActionError(
        error.response?.data?.message ||
          error.message ||
          "Unable to update order status."
      );
    } finally {
      setUpdating(false);
    }
  };

  const handleRejectOrder = async (event) => {
    event.preventDefault();
    if (!order || updating) return;

    const trimmed = rejectReason.trim();
    if (trimmed.length < 3) {
      setActionError("Please enter a rejection reason (at least 3 characters).");
      return;
    }

    setUpdating(true);
    setActionError("");
    setSuccessMessage("");

    try {
      const res = await updateOwnerOrderStatus(order._id, {
        status: "cancelled",
        reason: trimmed,
      });
      setOrder(res.order);
      setSuccessMessage(res.message || `Order ${order.orderNumber} rejected.`);
      setRejectOpen(false);
      setRejectReason("");
    } catch (error) {
      setActionError(
        error.response?.data?.message ||
          error.message ||
          "Unable to reject order."
      );
    } finally {
      setUpdating(false);
    }
  };

  const statusMeta =
    ORDER_STATUS_META[order?.orderStatus] || {
      label: order?.orderStatus || "",
      badgeClass: "bg-stone-100 text-stone-700",
    };
  const paymentMeta =
    PAYMENT_STATUS_META[order?.payment?.status] || {
      label: order?.payment?.status || "",
      badgeClass: "bg-stone-100 text-stone-700",
    };
  const nextStage = order ? NEXT_STAGE[order.orderStatus] || null : null;
  const canReject =
    order?.orderStatus === "placed" || order?.orderStatus === "confirmed";
  const isUnpaidOnline =
    order?.payment?.method === "razorpay" && order?.payment?.status !== "paid";

  return (
    <div className="min-h-screen bg-[#fffaf7] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-4 flex items-center justify-between gap-4">
          <Link
            to="/owner/orders"
            className="text-sm font-semibold text-[#e23d28] hover:underline"
          >
            &larr; Back to Owner Orders
          </Link>

          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="cursor-pointer rounded-full border border-orange-200 bg-white px-4 py-1.5 text-xs font-semibold text-[#c83120] hover:bg-orange-50"
          >
            Refresh
          </button>
        </div>

        <OwnerNav />

        {successMessage ? (
          <div
            role="status"
            className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            {successMessage}
          </div>
        ) : null}

        {actionError ? (
          <div
            role="alert"
            className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
          >
            {actionError}
          </div>
        ) : null}

        {loading ? (
          <div
            className="rounded-3xl border border-orange-100 bg-white px-6 py-16 text-center"
            role="status"
          >
            <ClipLoader size={28} color="#e23d28" />
            <p className="mt-3 text-sm text-stone-500">
              Loading order details...
            </p>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-3xl border border-red-200 bg-white px-6 py-12 text-center"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Could not load order
            </h2>
            <p className="mt-2 text-sm text-stone-600">{loadError}</p>
            <button
              type="button"
              onClick={() => setRefreshKey((k) => k + 1)}
              className="mt-5 cursor-pointer rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Try again
            </button>
          </div>
        ) : order ? (
          <div className="space-y-6">
            <section className="rounded-3xl border border-orange-100 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
                    Order #{order.orderNumber}
                  </p>
                  <h1 className="mt-1 text-2xl font-black text-stone-900">
                    {order.deliveryAddress?.fullName || "Customer Order"}
                  </h1>
                  <p className="mt-1 text-sm text-stone-500">
                    Placed on {formatOrderDate(order.createdAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${paymentMeta.badgeClass}`}
                  >
                    {order.payment?.method === "cod" ? "COD" : "Razorpay"} ·{" "}
                    {paymentMeta.label}
                  </span>
                </div>
              </div>

              {order.orderStatus === "cancelled" && order.cancellationReason ? (
                <div className="mt-4 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-800">
                  <span className="font-semibold">Cancellation reason:</span>{" "}
                  {order.cancellationReason}
                </div>
              ) : null}

              {(nextStage && !isUnpaidOnline) || canReject ? (
                <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-stone-100 pt-4">
                  {nextStage && !isUnpaidOnline ? (
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() => handleAdvanceStatus(nextStage.status)}
                      className="cursor-pointer rounded-full bg-[#e23d28] px-5 py-2 text-sm font-semibold text-white hover:bg-[#c83120] disabled:opacity-50"
                    >
                      {updating ? "Updating..." : nextStage.label}
                    </button>
                  ) : null}

                  {canReject ? (
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() => setRejectOpen((prev) => !prev)}
                      className="cursor-pointer rounded-full border border-red-200 px-5 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      {rejectOpen ? "Close Reject Form" : "Reject Order"}
                    </button>
                  ) : null}
                </div>
              ) : null}

              {rejectOpen ? (
                <form
                  onSubmit={handleRejectOrder}
                  className="mt-4 space-y-3 rounded-2xl border border-red-100 bg-red-50/40 p-4"
                >
                  <label
                    htmlFor="detail-reject-reason"
                    className="block text-xs font-bold uppercase tracking-wide text-stone-600"
                  >
                    Rejection reason
                  </label>
                  <textarea
                    id="detail-reject-reason"
                    rows={2}
                    required
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Reason for rejecting this order..."
                    className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRejectOpen(false)}
                      className="cursor-pointer rounded-full border border-stone-300 bg-white px-4 py-1.5 text-xs font-semibold text-stone-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={updating}
                      className="cursor-pointer rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      {updating ? "Rejecting..." : "Confirm Rejection"}
                    </button>
                  </div>
                </form>
              ) : null}
            </section>

            <div className="grid gap-6 md:grid-cols-2">
              <section className="rounded-3xl border border-orange-100 bg-white p-6 shadow-sm">
                <h2 className="text-base font-bold text-stone-900">
                  Customer Delivery Details
                </h2>
                <div className="mt-3 space-y-1 text-sm text-stone-600">
                  <p className="font-semibold text-stone-900">
                    {order.deliveryAddress?.fullName}
                  </p>
                  <p>Mobile: {order.deliveryAddress?.mobile}</p>
                  <p>
                    {[
                      order.deliveryAddress?.houseNumber,
                      order.deliveryAddress?.street,
                      order.deliveryAddress?.landmark,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                  <p>
                    {[
                      order.deliveryAddress?.area,
                      order.deliveryAddress?.city,
                      order.deliveryAddress?.state,
                    ]
                      .filter(Boolean)
                      .join(", ")}{" "}
                    - {order.deliveryAddress?.pincode}
                  </p>
                </div>
              </section>

              <section className="rounded-3xl border border-orange-100 bg-white p-6 shadow-sm">
                <h2 className="text-base font-bold text-stone-900">
                  Bill Breakdown
                </h2>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between text-stone-600">
                    <dt>Item Total</dt>
                    <dd>{formatCurrency(order.bill?.itemTotal)}</dd>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <dt>Delivery Fee</dt>
                    <dd>{formatCurrency(order.bill?.deliveryFee)}</dd>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <dt>Platform Fee</dt>
                    <dd>{formatCurrency(order.bill?.platformFee)}</dd>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <dt>Tax</dt>
                    <dd>{formatCurrency(order.bill?.tax)}</dd>
                  </div>
                  {Number(order.bill?.discount) > 0 ? (
                    <div className="flex justify-between text-emerald-700">
                      <dt>Discount</dt>
                      <dd>-{formatCurrency(order.bill?.discount)}</dd>
                    </div>
                  ) : null}
                  <div className="flex justify-between border-t border-stone-100 pt-2 text-base font-black text-stone-900">
                    <dt>Grand Total</dt>
                    <dd>{formatCurrency(order.bill?.grandTotal)}</dd>
                  </div>
                </dl>
              </section>
            </div>

            <section className="rounded-3xl border border-orange-100 bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-base font-bold text-stone-900">
                Items Ordered ({order.items?.length || 0})
              </h2>
              <div className="divide-y divide-stone-100">
                {(order.items || []).map((item, idx) => (
                  <div
                    key={`${item.food || item.name}-${idx}`}
                    className="flex items-center justify-between gap-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <ImageWithFallback
                        src={item.image}
                        alt={item.name}
                        className="h-14 w-14 rounded-xl object-cover"
                      />
                      <div>
                        <p className="text-sm font-bold text-stone-900">
                          {item.name}
                        </p>
                        <p className="text-xs text-stone-500">
                          {item.quantity} x {formatCurrency(item.unitPrice)}
                        </p>
                      </div>
                    </div>
                    <p className="text-sm font-bold text-stone-900">
                      {formatCurrency(item.lineTotal)}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : null}
      </main>
    </div>
  );
}

export default OwnerOrderDetails;
