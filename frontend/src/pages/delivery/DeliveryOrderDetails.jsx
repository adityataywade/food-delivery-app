import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  FiArrowLeft,
  FiMapPin,
  FiPhone,
  FiShoppingBag,
  FiUser,
} from "react-icons/fi";
import {
  fetchDeliveryOrderById,
  formatInr,
  getDeliveryErrorInfo,
  markOrderDelivered,
  markOrderPickedUp,
} from "../../api/deliveryApi";
import DeliveryLayout from "../../components/delivery/DeliveryLayout";
import DeliveryTimeline from "../../components/delivery/DeliveryTimeline";
import { useSocketEvents } from "../../hooks/useSocketEvents";
import { joinOrderRoom } from "../../socket/socketClient";
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  formatOrderDate,
} from "../../utils/orderFormatting";

function DeliveryOrderDetails() {
  const { orderId } = useParams();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [mutating, setMutating] = useState(false);
  const [codDialogOpen, setCodDialogOpen] = useState(false);
  const [codConfirmedChecked, setCodConfirmedChecked] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadOrder = async () => {
      setLoading(true);
      setErrorMessage("");
      setNotFound(false);
      try {
        const fetched = await fetchDeliveryOrderById(orderId, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setOrder(fetched);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const info = getDeliveryErrorInfo(
          error,
          "Unable to load delivery order details."
        );
        if (info.status === 404) {
          setNotFound(true);
        } else {
          setErrorMessage(info.message);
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

  const applyLiveDeliveryOrder = (incoming, extra = {}) => {
    if (!incoming?._id || String(incoming._id) !== String(orderId)) return;
    setOrder((prev) =>
      prev ? { ...prev, ...incoming, ...extra } : { ...incoming, ...extra }
    );
  };

  useSocketEvents(
    {
      "order:pickedUp": (payload) => applyLiveDeliveryOrder(payload?.order),
      "order:delivered": (payload) =>
        applyLiveDeliveryOrder(payload?.order, {
          deliveryFeeEarned: payload?.deliveryFeeEarned,
        }),
      "order:statusUpdated": (payload) => applyLiveDeliveryOrder(payload?.order),
    },
    {
      enabled: Boolean(orderId),
      onReconnect: () => setRefreshKey((k) => k + 1),
    }
  );

  const handlePickup = async () => {
    if (!order || mutating) return;
    setMutating(true);
    setActionError("");
    setSuccessMessage("");
    try {
      const res = await markOrderPickedUp(order._id);
      setOrder(res.order);
      setSuccessMessage(res.message || "Order marked as picked up.");
    } catch (error) {
      const info = getDeliveryErrorInfo(
        error,
        "Unable to mark order as picked up."
      );
      setActionError(info.message);
    } finally {
      setMutating(false);
    }
  };

  const executeDeliver = async ({ codCollected = false } = {}) => {
    if (!order || mutating) return;
    setMutating(true);
    setActionError("");
    setSuccessMessage("");
    try {
      const res = await markOrderDelivered(order._id, { codCollected });
      setOrder(res.order);
      setCodDialogOpen(false);
      setCodConfirmedChecked(false);
      setSuccessMessage(res.message || "Order marked as delivered.");
    } catch (error) {
      const info = getDeliveryErrorInfo(
        error,
        "Unable to mark order as delivered."
      );
      setActionError(info.message);
    } finally {
      setMutating(false);
    }
  };

  const statusMeta =
    ORDER_STATUS_META[order?.orderStatus] || {
      label: order?.orderStatus || "",
      badgeClass: "bg-slate-100 text-[#0F172A]",
    };
  const paymentMeta =
    PAYMENT_STATUS_META[order?.payment?.status] || {
      label: order?.payment?.status || "",
      badgeClass: "bg-slate-100 text-[#0F172A]",
    };
  const isRazorpayUnpaid =
    order?.payment?.method === "razorpay" && order?.payment?.status !== "paid";

  return (
    <DeliveryLayout
      title={order ? `Order ${order.orderNumber}` : "Delivery Order Details"}
      subtitle="Full pickup, customer drop-off, payment, and timeline breakdown"
      onRefresh={() => setRefreshKey((k) => k + 1)}
      refreshing={loading}
      actions={
        <Link
          to="/delivery/active"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
        >
          <FiArrowLeft size={14} />
          <span>Active Delivery</span>
        </Link>
      }
    >
      {successMessage ? (
        <div
          role="status"
          className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-[#14532D]"
        >
          {successMessage}
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[#EF4444]"
        >
          {actionError}
        </div>
      ) : null}

      {loading ? (
        <div
          className="space-y-4"
          role="status"
          aria-label="Loading order details"
        >
          <div className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white p-6" />
          <div className="h-60 animate-pulse rounded-2xl border border-slate-200 bg-white p-6" />
        </div>
      ) : notFound ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <h2 className="text-xl font-bold text-[#0F172A]">
            Assigned order not found
          </h2>
          <p className="mt-2 text-sm text-[#64748B]">
            This order does not exist or is not assigned to your delivery
            partner account.
          </p>
          <Link
            to="/delivery"
            className="mt-5 inline-block rounded-xl bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
          >
            Back to Dashboard
          </Link>
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-white p-8 text-center"
        >
          <h2 className="text-lg font-bold text-[#0F172A]">
            Could not load order details
          </h2>
          <p className="mt-2 text-sm text-[#64748B]">{errorMessage}</p>
          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="mt-5 cursor-pointer rounded-xl bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Try again
          </button>
        </div>
      ) : order ? (
        <div className="space-y-6">
          {/* 1. Order Information & Actions */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#16A34A]">
                  Order Information
                </p>
                <h2 className="mt-1 text-xl font-black text-[#0F172A]">
                  {order.orderNumber}
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
                  Placed {formatOrderDate(order.createdAt)}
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

            <div className="mt-4">
              <DeliveryTimeline
                orderStatus={order.orderStatus}
                deliveryTiming={order.deliveryTiming}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div className="text-xs text-[#64748B]">
                <p>
                  Assigned:{" "}
                  <strong className="text-[#0F172A]">
                    {formatOrderDate(order.deliveryTiming?.assignedAt)}
                  </strong>
                </p>
                {order.deliveryTiming?.pickedUpAt ? (
                  <p>
                    Picked Up:{" "}
                    <strong className="text-[#0F172A]">
                      {formatOrderDate(order.deliveryTiming.pickedUpAt)}
                    </strong>
                  </p>
                ) : null}
                {order.deliveryTiming?.deliveredAt ? (
                  <p>
                    Delivered:{" "}
                    <strong className="text-[#16A34A]">
                      {formatOrderDate(order.deliveryTiming.deliveredAt)}
                    </strong>
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                {order.orderStatus === "ready" ? (
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={handlePickup}
                    className="min-h-11 cursor-pointer rounded-xl bg-[#14532D] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#166534] disabled:opacity-60"
                  >
                    {mutating ? "Updating..." : "Mark as Picked Up"}
                  </button>
                ) : null}
                {order.orderStatus === "picked_up" ? (
                  <button
                    type="button"
                    disabled={mutating || isRazorpayUnpaid}
                    onClick={() => {
                      if (order.payment?.method === "cod") {
                        setCodConfirmedChecked(false);
                        setCodDialogOpen(true);
                      } else {
                        executeDeliver({ codCollected: false });
                      }
                    }}
                    className="min-h-11 cursor-pointer rounded-xl bg-[#16A34A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#15803D] disabled:opacity-60"
                  >
                    {mutating ? "Completing..." : "Mark as Delivered"}
                  </button>
                ) : null}
              </div>
            </div>
          </section>

          {/* 2. Restaurant Pickup & 3. Customer Delivery */}
          <div className="grid gap-5 md:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#64748B]">
                <FiShoppingBag className="text-[#14532D]" />
                Restaurant Pickup Information
              </h3>
              <p className="mt-3 text-base font-bold text-[#0F172A]">
                {order.restaurantSnapshot?.name}
              </p>
              <p className="mt-1 text-sm text-[#64748B]">
                {order.restaurantSnapshot?.address || "Address unavailable"}
              </p>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#64748B]">
                <FiMapPin className="text-[#3B82F6]" />
                Customer Delivery Information
              </h3>
              <p className="mt-3 flex items-center gap-2 text-base font-bold text-[#0F172A]">
                <FiUser size={15} className="text-[#64748B]" />
                <span>{order.deliveryAddress?.fullName}</span>
              </p>
              <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-[#14532D]">
                <FiPhone size={14} />
                <span>{order.deliveryAddress?.mobile}</span>
              </p>
              <p className="mt-2 text-sm leading-6 text-[#64748B]">
                {[
                  order.deliveryAddress?.houseNumber,
                  order.deliveryAddress?.street,
                  order.deliveryAddress?.landmark,
                  order.deliveryAddress?.area,
                  order.deliveryAddress?.city,
                  order.deliveryAddress?.state,
                ]
                  .filter(Boolean)
                  .join(", ")}{" "}
                - {order.deliveryAddress?.pincode}
              </p>
            </section>
          </div>

          {/* 4. Items & 5. Payment Details */}
          <div className="grid gap-5 md:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#64748B]">
                Items ({order.items?.length || 0})
              </h3>
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {(order.items || []).map((item, idx) => (
                  <li
                    key={`${item.food || item.name}-${idx}`}
                    className="flex items-center justify-between py-2.5"
                  >
                    <span className="text-[#0F172A]">
                      <strong>{item.quantity}x</strong> {item.name}
                    </span>
                    <span className="font-semibold tabular-nums text-[#0F172A]">
                      {formatInr(item.lineTotal)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#64748B]">
                Payment &amp; Rider Payout
              </h3>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between text-[#64748B]">
                  <dt>Payment Method</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {order.payment?.method === "cod"
                      ? "Cash on Delivery"
                      : "Razorpay"}
                  </dd>
                </div>
                <div className="flex justify-between text-[#64748B]">
                  <dt>Payment Status</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {paymentMeta.label}
                  </dd>
                </div>
                <div className="flex justify-between text-[#64748B]">
                  <dt>Order Total</dt>
                  <dd className="font-bold tabular-nums text-[#0F172A]">
                    {formatInr(order.bill?.grandTotal)}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-black">
                  <dt className="text-[#0F172A]">Your Payout</dt>
                  <dd className="tabular-nums text-[#16A34A]">
                    {formatInr(order.deliveryFeeEarned)}
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </div>
      ) : null}

      {codDialogOpen && order ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="detail-cod-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h2
              id="detail-cod-title"
              className="text-lg font-bold text-[#0F172A]"
            >
              Confirm Cash Collection
            </h2>
            <p className="mt-2 text-sm text-[#64748B]">
              Confirm you collected{" "}
              <strong className="tabular-nums text-[#0F172A]">
                {formatInr(order.bill?.grandTotal)}
              </strong>{" "}
              in cash before closing this delivery.
            </p>
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-sm text-[#0F172A]">
              <input
                type="checkbox"
                checked={codConfirmedChecked}
                onChange={(e) => setCodConfirmedChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#14532D]"
              />
              <span>Cash collected in full</span>
            </label>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={mutating}
                onClick={() => setCodDialogOpen(false)}
                className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-[#0F172A]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={mutating || !codConfirmedChecked}
                onClick={() => executeDeliver({ codCollected: true })}
                className="cursor-pointer rounded-xl bg-[#16A34A] px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                {mutating ? "Confirming..." : "Confirm Cash Collected"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </DeliveryLayout>
  );
}

export default DeliveryOrderDetails;
