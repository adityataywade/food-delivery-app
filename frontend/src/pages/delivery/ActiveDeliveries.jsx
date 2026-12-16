import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  FiCheckCircle,
  FiMapPin,
  FiNavigation,
  FiPhone,
  FiShoppingBag,
  FiUser,
} from "react-icons/fi";
import { ClipLoader } from "react-spinners";
import {
  fetchAssignedDeliveries,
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
} from "../../utils/orderFormatting";

function ActiveDeliveries() {
  const location = useLocation();
  const initialBanner = location.state?.banner || "";

  const [order, setOrder] = useState(null);
  const [completedOrder, setCompletedOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [bannerMessage, setBannerMessage] = useState(initialBanner);
  const [mutating, setMutating] = useState(false);
  const [codDialogOpen, setCodDialogOpen] = useState(false);
  const [codConfirmedChecked, setCodConfirmedChecked] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadAssigned = async () => {
      setLoading(true);
      setErrorMessage("");
      try {
        const res = await fetchAssignedDeliveries({ signal: controller.signal });
        if (controller.signal.aborted) return;
        setOrder(res.orders[0] || null);
      } catch (error) {
        if (controller.signal.aborted) return;
        const info = getDeliveryErrorInfo(
          error,
          "Unable to load your active delivery."
        );
        setErrorMessage(info.message);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadAssigned();
    return () => controller.abort();
  }, [refreshKey]);

  const activeOrderId = order?._id;
  useEffect(() => {
    if (!activeOrderId) return undefined;
    return joinOrderRoom(activeOrderId);
  }, [activeOrderId]);

  useSocketEvents(
    {
      "order:assigned": () => setRefreshKey((k) => k + 1),
      "order:pickedUp": (payload) => {
        const incoming = payload?.order;
        if (!incoming?._id) return;
        setOrder((prev) =>
          prev && prev._id === incoming._id ? { ...prev, ...incoming } : prev
        );
      },
      "order:delivered": (payload) => {
        const incoming = payload?.order;
        if (!incoming?._id) return;
        setOrder((prev) => {
          if (prev && prev._id === incoming._id) {
            setCompletedOrder({
              ...prev,
              ...incoming,
              deliveryFeeEarned:
                payload?.deliveryFeeEarned ?? prev.deliveryFeeEarned,
            });
            return null;
          }
          return prev;
        });
      },
      "order:statusUpdated": (payload) => {
        const incoming = payload?.order;
        if (!incoming?._id) return;
        setOrder((prev) =>
          prev && prev._id === incoming._id ? { ...prev, ...incoming } : prev
        );
      },
    },
    {
      enabled: true,
      onReconnect: () => setRefreshKey((k) => k + 1),
    }
  );

  const handlePickup = async () => {
    if (!order || mutating) return;
    setMutating(true);
    setActionError("");
    setBannerMessage("");

    try {
      const res = await markOrderPickedUp(order._id);
      setOrder(res.order);
      setBannerMessage(
        res.message || "Order marked as picked up. Proceed to customer drop."
      );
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
    setBannerMessage("");

    try {
      const res = await markOrderDelivered(order._id, { codCollected });
      setCompletedOrder(res.order);
      setOrder(null);
      setCodDialogOpen(false);
      setCodConfirmedChecked(false);
    } catch (error) {
      const info = getDeliveryErrorInfo(
        error,
        "Unable to complete delivery."
      );
      setActionError(info.message);
    } finally {
      setMutating(false);
    }
  };

  const handleMarkDeliveredClick = () => {
    if (!order || mutating) return;
    setActionError("");
    if (order.payment?.method === "cod") {
      setCodConfirmedChecked(false);
      setCodDialogOpen(true);
      return;
    }
    executeDeliver({ codCollected: false });
  };

  const statusMeta = order
    ? ORDER_STATUS_META[order.orderStatus] || {
        label: order.orderStatus,
        badgeClass: "bg-slate-100 text-[#0F172A]",
      }
    : null;
  const paymentMeta = order
    ? PAYMENT_STATUS_META[order.payment?.status] || {
        label: order.payment?.status || "Pending",
        badgeClass: "bg-slate-100 text-[#0F172A]",
      }
    : null;

  const isRazorpayUnpaid =
    order?.payment?.method === "razorpay" && order?.payment?.status !== "paid";

  return (
    <DeliveryLayout
      title="Active Delivery"
      subtitle="Step-by-step pickup and drop workflow"
      onRefresh={() => {
        setCompletedOrder(null);
        setRefreshKey((k) => k + 1);
      }}
      refreshing={loading}
    >
      {bannerMessage ? (
        <div
          role="status"
          className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-[#14532D]"
        >
          {bannerMessage}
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
          aria-label="Loading active delivery"
        >
          <div className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white p-6" />
          <div className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white p-6" />
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs"
        >
          <h2 className="text-lg font-bold text-[#0F172A]">
            Could not load active delivery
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
      ) : completedOrder ? (
        <section className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-xs">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-[#16A34A]">
            <FiCheckCircle size={32} aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-2xl font-black text-[#0F172A]">
            Delivery Completed
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Order <strong>{completedOrder.orderNumber}</strong> has been marked as
            delivered.
          </p>

          <div className="mx-auto mt-6 max-w-sm rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#14532D]">
              Earned Payout
            </p>
            <p className="mt-1 text-3xl font-black tabular-nums text-[#16A34A]">
              {formatInr(completedOrder.deliveryFeeEarned)}
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              {completedOrder.payment?.method === "cod"
                ? "COD cash settlement recorded as Paid"
                : "Prepaid Razorpay order settled"}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/delivery/available"
              className="inline-flex min-h-11 items-center rounded-xl bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166534]"
            >
              Find Next Delivery
            </Link>
            <Link
              to="/delivery/earnings"
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              View Earnings
            </Link>
            <Link
              to="/delivery"
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              Back to Dashboard
            </Link>
          </div>
        </section>
      ) : !order ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F1F5F9] text-[#14532D]">
            <FiNavigation size={24} aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-bold text-[#0F172A]">
            No active delivery assigned
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#64748B]">
            Claim a ready order from the Available Orders queue to view pickup
            and drop-off instructions here.
          </p>
          <Link
            to="/delivery/available"
            className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
          >
            Go to Available Orders
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#16A34A]">
                  {order.orderNumber}
                </p>
                <h2 className="mt-1 text-xl font-black text-[#0F172A]">
                  {order.restaurantSnapshot?.name || "Restaurant Pickup"}
                </h2>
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

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div>
                <p className="text-xs text-[#64748B]">Your Payout</p>
                <p className="text-lg font-black tabular-nums text-[#16A34A]">
                  {formatInr(order.deliveryFeeEarned)}
                </p>
              </div>

              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                <Link
                  to={`/delivery/order/${order._id}`}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                >
                  Full Details
                </Link>

                {order.orderStatus === "ready" ? (
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={handlePickup}
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#14532D] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#166534] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {mutating ? (
                      <>
                        <ClipLoader size={15} color="#FFFFFF" />
                        <span>Updating...</span>
                      </>
                    ) : (
                      "Mark as Picked Up"
                    )}
                  </button>
                ) : null}

                {order.orderStatus === "picked_up" ? (
                  <button
                    type="button"
                    disabled={mutating || isRazorpayUnpaid}
                    onClick={handleMarkDeliveredClick}
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#15803D] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {mutating ? (
                      <>
                        <ClipLoader size={15} color="#FFFFFF" />
                        <span>Completing...</span>
                      </>
                    ) : (
                      "Mark as Delivered"
                    )}
                  </button>
                ) : null}
              </div>
            </div>

            {isRazorpayUnpaid ? (
              <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-[#EF4444]">
                Razorpay payment is not marked as paid yet. Delivery cannot be
                completed without verified payment.
              </p>
            ) : null}
          </section>

          {/* Pickup & Customer Drop Details */}
          <div className="grid gap-5 md:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#64748B]">
                <FiShoppingBag className="text-[#14532D]" />
                Restaurant Pickup
              </h3>
              <p className="mt-3 text-base font-bold text-[#0F172A]">
                {order.restaurantSnapshot?.name}
              </p>
              <p className="mt-1 text-sm text-[#64748B]">
                {order.restaurantSnapshot?.address ||
                  "Restaurant address unavailable"}
              </p>

              <h4 className="mt-5 border-t border-slate-100 pt-4 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Items ({order.items?.length || 0})
              </h4>
              <ul className="mt-2 space-y-2 text-sm">
                {(order.items || []).map((item, idx) => (
                  <li
                    key={`${item.food || item.name}-${idx}`}
                    className="flex justify-between gap-2 text-[#0F172A]"
                  >
                    <span>
                      <strong className="font-semibold">{item.quantity}x</strong>{" "}
                      {item.name}
                    </span>
                    <span className="tabular-nums text-[#64748B]">
                      {formatInr(item.lineTotal)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#64748B]">
                <FiMapPin className="text-[#3B82F6]" />
                Customer Drop-off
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

              <div className="mt-5 rounded-xl bg-[#F8FAFC] p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#64748B]">Order Total</span>
                  <span className="font-black tabular-nums text-[#0F172A]">
                    {formatInr(order.bill?.grandTotal)}
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-[#64748B]">
                  {order.payment?.method === "cod"
                    ? `Collect ${formatInr(order.bill?.grandTotal)} in cash on handoff.`
                    : "Already paid online via Razorpay — do not collect cash."}
                </p>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Mandatory COD Collection Confirmation Dialog */}
      {codDialogOpen && order ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cod-confirm-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h2
              id="cod-confirm-title"
              className="text-lg font-bold text-[#0F172A]"
            >
              Confirm Cash Collection
            </h2>
            <p className="mt-2 text-sm text-[#64748B]">
              Verify that you have received the full Cash on Delivery amount
              from <strong>{order.deliveryAddress?.fullName}</strong> before
              completing this delivery.
            </p>

            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-center">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-900">
                Cash to Collect
              </p>
              <p className="mt-1 text-2xl font-black tabular-nums text-[#0F172A]">
                {formatInr(order.bill?.grandTotal)}
              </p>
            </div>

            <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-sm text-[#0F172A]">
              <input
                type="checkbox"
                checked={codConfirmedChecked}
                onChange={(e) => setCodConfirmedChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#14532D]"
              />
              <span>
                I confirm I collected{" "}
                <strong className="tabular-nums">
                  {formatInr(order.bill?.grandTotal)}
                </strong>{" "}
                in cash from the customer.
              </span>
            </label>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={mutating}
                onClick={() => setCodDialogOpen(false)}
                className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={mutating || !codConfirmedChecked}
                onClick={() => executeDeliver({ codCollected: true })}
                className="cursor-pointer rounded-xl bg-[#16A34A] px-5 py-2 text-sm font-bold text-white hover:bg-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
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

export default ActiveDeliveries;
