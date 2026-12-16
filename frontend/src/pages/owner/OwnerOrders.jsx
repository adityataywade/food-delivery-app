import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { Link } from "react-router-dom";
import { ClipLoader } from "react-spinners";
import { fetchOwnerOrders, updateOwnerOrderStatus } from "../../api/ownerApi";
import Navbar from "../../components/Navbar";
import OwnerNav from "../../components/OwnerNav";
import Pagination from "../../components/Pagination";
import { useSocketEvents } from "../../hooks/useSocketEvents";
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  formatCurrency,
  formatOrderDate,
} from "../../utils/orderFormatting";

const STATUS_TABS = [
  { value: "all", label: "All" },
  { value: "placed", label: "Placed" },
  { value: "confirmed", label: "Confirmed" },
  { value: "preparing", label: "Preparing" },
  { value: "ready", label: "Ready" },
  { value: "picked_up", label: "Picked Up" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
];

const NEXT_STAGE = {
  placed: { status: "confirmed", label: "Accept Order" },
  confirmed: { status: "preparing", label: "Start Preparing" },
  preparing: { status: "ready", label: "Mark Ready" },
};

function OwnerOrders() {
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    totalPages: 0,
    totalOrders: 0,
  });

  const [loading, setLoading] = useState(true);
  const [noRestaurant, setNoRestaurant] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [rejectModalOrder, setRejectModalOrder] = useState(null);
  const [rejectReason, setRejectReason] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    const loadOrders = async () => {
      setLoading(true);
      setLoadError("");
      setNoRestaurant(false);

      try {
        const data = await fetchOwnerOrders(
          { status: statusFilter, page, limit: 12 },
          { signal: controller.signal }
        );
        if (controller.signal.aborted) return;
        setOrders(Array.isArray(data.orders) ? data.orders : []);
        setPagination(
          data.pagination || { currentPage: 1, totalPages: 0, totalOrders: 0 }
        );
      } catch (error) {
        if (controller.signal.aborted) return;
        if (isAxiosError(error) && error.response?.status === 404) {
          setNoRestaurant(true);
        } else {
          setLoadError(
            error.response?.data?.message ||
              error.message ||
              "Unable to load orders."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadOrders();
    return () => controller.abort();
  }, [statusFilter, page, refreshKey]);

  const applyOwnerOrderSocket = (incoming, { allowInsert = false } = {}) => {
    if (!incoming?._id) return;
    const matchesTab =
      statusFilter === "all" || incoming.orderStatus === statusFilter;

    setOrders((prev) => {
      const exists = prev.some((item) => item._id === incoming._id);
      if (exists) {
        if (!matchesTab) {
          return prev.filter((item) => item._id !== incoming._id);
        }
        return prev.map((item) =>
          item._id === incoming._id ? { ...item, ...incoming } : item
        );
      }
      if (allowInsert && matchesTab && page === 1) {
        return [incoming, ...prev];
      }
      return prev;
    });
  };

  useSocketEvents(
    {
      "order:created": (payload) =>
        applyOwnerOrderSocket(payload?.order, { allowInsert: true }),
      "order:statusUpdated": (payload) => applyOwnerOrderSocket(payload?.order),
      "order:assigned": (payload) => applyOwnerOrderSocket(payload?.order),
      "order:pickedUp": (payload) => applyOwnerOrderSocket(payload?.order),
      "order:delivered": (payload) => applyOwnerOrderSocket(payload?.order),
    },
    {
      enabled: !noRestaurant,
      onReconnect: () => setRefreshKey((k) => k + 1),
    }
  );

  const handleAdvanceStatus = async (order, nextStatus) => {
    if (updatingOrderId) return;
    setUpdatingOrderId(order._id);
    setActionError("");
    setSuccessMessage("");

    try {
      const res = await updateOwnerOrderStatus(order._id, {
        status: nextStatus,
      });
      setOrders((prev) =>
        prev.map((item) => (item._id === order._id ? res.order : item))
      );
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
      setUpdatingOrderId(null);
    }
  };

  const handleSubmitRejection = async (event) => {
    event.preventDefault();
    if (!rejectModalOrder || updatingOrderId) return;

    const trimmedReason = rejectReason.trim();
    if (trimmedReason.length < 3) {
      setActionError("Please enter a rejection reason (at least 3 characters).");
      return;
    }

    setUpdatingOrderId(rejectModalOrder._id);
    setActionError("");
    setSuccessMessage("");

    try {
      const res = await updateOwnerOrderStatus(rejectModalOrder._id, {
        status: "cancelled",
        reason: trimmedReason,
      });
      setOrders((prev) =>
        prev.map((item) =>
          item._id === rejectModalOrder._id ? res.order : item
        )
      );
      setSuccessMessage(
        res.message || `Order ${rejectModalOrder.orderNumber} rejected.`
      );
      setRejectModalOrder(null);
      setRejectReason("");
    } catch (error) {
      setActionError(
        error.response?.data?.message ||
          error.message ||
          "Unable to reject order."
      );
    } finally {
      setUpdatingOrderId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#fffaf7] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#e23d28]">
              Partner workspace
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-stone-900 sm:text-3xl">
              Order Management
            </h1>
          </div>

          {!noRestaurant ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                Live Updates
              </span>
              <button
                type="button"
                onClick={() => setRefreshKey((k) => k + 1)}
                className="cursor-pointer rounded-full border border-orange-200 bg-white px-4 py-2 text-xs font-semibold text-[#c83120] hover:bg-orange-50"
              >
                Refresh
              </button>
            </div>
          ) : null}
        </div>

        <OwnerNav />

        {!noRestaurant ? (
          <div className="mb-6 flex flex-wrap gap-2">
            {STATUS_TABS.map((tab) => {
              const active = statusFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.value);
                    setPage(1);
                  }}
                  className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[#e23d28] text-white"
                      : "border border-stone-200 bg-white text-stone-700 hover:border-orange-200 hover:bg-orange-50"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        ) : null}

        {successMessage ? (
          <div
            role="status"
            className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            {successMessage}
          </div>
        ) : null}

        {actionError && !rejectModalOrder ? (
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
            <p className="mt-3 text-sm text-stone-500">Loading orders...</p>
          </div>
        ) : noRestaurant ? (
          <div className="rounded-3xl border border-dashed border-orange-200 bg-white px-6 py-14 text-center">
            <h2 className="text-xl font-bold text-stone-900">
              Create your restaurant first
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-stone-500">
              Set up your restaurant profile before managing customer orders.
            </p>
            <Link
              to="/owner/restaurant"
              className="mt-6 inline-block rounded-full bg-[#e23d28] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#c83120]"
            >
              Set up restaurant
            </Link>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-3xl border border-red-200 bg-white px-6 py-12 text-center"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Could not load orders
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
        ) : orders.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-orange-200 bg-white px-6 py-14 text-center">
            <h2 className="text-lg font-bold text-stone-900">
              No orders in this status
            </h2>
            <p className="mt-2 text-sm text-stone-500">
              Incoming customer orders for your restaurant will appear here.
            </p>
          </div>
        ) : (
          <>
            <p className="mb-3 text-sm font-medium text-stone-500">
              Showing {orders.length} of {pagination.totalOrders} order
              {pagination.totalOrders === 1 ? "" : "s"}
            </p>

            <div className="space-y-4">
              {orders.map((order) => {
                const statusMeta =
                  ORDER_STATUS_META[order.orderStatus] || {
                    label: order.orderStatus,
                    badgeClass: "bg-stone-100 text-stone-700",
                  };
                const paymentMeta =
                  PAYMENT_STATUS_META[order.payment?.status] || {
                    label: order.payment?.status || "Pending",
                    badgeClass: "bg-stone-100 text-stone-700",
                  };
                const nextStage = NEXT_STAGE[order.orderStatus] || null;
                const canReject =
                  order.orderStatus === "placed" ||
                  order.orderStatus === "confirmed";
                const isUnpaidOnline =
                  order.payment?.method === "razorpay" &&
                  order.payment?.status !== "paid";
                const isUpdating = updatingOrderId === order._id;

                return (
                  <article
                    key={order._id}
                    className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-extrabold text-stone-900">
                            {order.orderNumber}
                          </h2>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${paymentMeta.badgeClass}`}
                          >
                            {order.payment?.method === "cod" ? "COD" : "Razorpay"}{" "}
                            · {paymentMeta.label}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-stone-500">
                          {formatOrderDate(order.createdAt)} ·{" "}
                          {order.deliveryAddress?.fullName} (
                          {order.deliveryAddress?.mobile}) ·{" "}
                          {order.deliveryAddress?.area},{" "}
                          {order.deliveryAddress?.city}
                        </p>
                      </div>

                      <p className="text-base font-black text-stone-900">
                        {formatCurrency(order.bill?.grandTotal)}
                      </p>
                    </div>

                    <div className="mt-3 rounded-2xl bg-stone-50 px-4 py-2.5 text-xs text-stone-700">
                      {(order.items || [])
                        .map((item) => `${item.quantity}x ${item.name}`)
                        .join(", ")}
                    </div>

                    {order.orderStatus === "cancelled" &&
                    order.cancellationReason ? (
                      <p className="mt-2 text-xs text-red-700">
                        Reason: {order.cancellationReason}
                      </p>
                    ) : null}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
                      <Link
                        to={`/owner/orders/${order._id}`}
                        className="text-xs font-bold text-[#e23d28] hover:underline"
                      >
                        View details &rarr;
                      </Link>

                      <div className="flex flex-wrap items-center gap-2">
                        {canReject ? (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => {
                              setActionError("");
                              setRejectReason("");
                              setRejectModalOrder(order);
                            }}
                            className="cursor-pointer rounded-full border border-red-200 px-4 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        ) : null}

                        {nextStage && !isUnpaidOnline ? (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() =>
                              handleAdvanceStatus(order, nextStage.status)
                            }
                            className="cursor-pointer rounded-full bg-[#e23d28] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#c83120] disabled:opacity-50"
                          >
                            {isUpdating ? "Updating..." : nextStage.label}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <Pagination
              currentPage={pagination.currentPage}
              totalPages={pagination.totalPages}
              onPageChange={setPage}
              disabled={loading}
              label="Orders pagination"
            />
          </>
        )}
      </main>

      {rejectModalOrder ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-order-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <h2
              id="reject-order-title"
              className="text-lg font-bold text-stone-900"
            >
              Reject order {rejectModalOrder.orderNumber}
            </h2>
            <p className="mt-1 text-sm text-stone-500">
              Provide a clear reason for rejecting this order.
            </p>

            {actionError ? (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
              >
                {actionError}
              </div>
            ) : null}

            <form onSubmit={handleSubmitRejection} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="reject-reason-input"
                  className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-600"
                >
                  Rejection reason
                </label>
                <textarea
                  id="reject-reason-input"
                  rows={3}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="e.g. Ingredient out of stock / Kitchen closing early"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={Boolean(updatingOrderId)}
                  onClick={() => {
                    setRejectModalOrder(null);
                    setRejectReason("");
                    setActionError("");
                  }}
                  className="cursor-pointer rounded-full border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={Boolean(updatingOrderId)}
                  className="cursor-pointer rounded-full bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {updatingOrderId ? "Rejecting..." : "Confirm Rejection"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default OwnerOrders;
