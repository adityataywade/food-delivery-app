import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  FiAlertTriangle,
  FiCheckCircle,
  FiMapPin,
  FiNavigation,
  FiPackage,
} from "react-icons/fi";
import { ClipLoader } from "react-spinners";
import {
  acceptDeliveryOrder,
  fetchAvailableDeliveries,
  formatInr,
  getDeliveryErrorInfo,
} from "../../api/deliveryApi";
import DeliveryLayout from "../../components/delivery/DeliveryLayout";
import Pagination from "../../components/Pagination";
import { useSocketEvents } from "../../hooks/useSocketEvents";
import { formatOrderDate } from "../../utils/orderFormatting";

function AvailableQueueSkeleton() {
  return (
    <div
      className="grid gap-4 md:grid-cols-2"
      role="status"
      aria-label="Loading available orders"
    >
      {Array.from({ length: 4 }).map((_, idx) => (
        <div
          key={idx}
          className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
        />
      ))}
    </div>
  );
}

function AvailableDeliveries() {
  const navigate = useNavigate();

  const [isAvailable, setIsAvailable] = useState(true);
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    totalPages: 0,
    totalOrders: 0,
  });
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [actionBanner, setActionBanner] = useState(null);
  const [acceptingOrderId, setAcceptingOrderId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadQueue = async () => {
      setLoading(true);
      setErrorMessage("");
      try {
        const res = await fetchAvailableDeliveries(
          { page, limit: 12 },
          { signal: controller.signal }
        );
        if (controller.signal.aborted) return;
        setIsAvailable(res.isAvailable);
        setOrders(res.orders);
        setPagination(res.pagination);
      } catch (error) {
        if (controller.signal.aborted) return;
        const info = getDeliveryErrorInfo(
          error,
          "Unable to load available pickup orders."
        );
        setErrorMessage(info.message);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadQueue();
    return () => controller.abort();
  }, [page, refreshKey]);

  useSocketEvents(
    {
      "delivery:availableOrder": (payload) => {
        const incoming = payload?.order;
        if (!incoming?._id || !isAvailable || page !== 1) return;
        setOrders((prev) =>
          prev.some((o) => o._id === incoming._id) ? prev : [incoming, ...prev]
        );
        setPagination((prev) => ({
          ...prev,
          totalOrders: Number(prev.totalOrders || 0) + 1,
        }));
      },
      "delivery:orderRemoved": (payload) => {
        const removedId = payload?.orderId;
        if (!removedId) return;
        setOrders((prev) => {
          const hadOrder = prev.some((o) => String(o._id) === String(removedId));
          if (!hadOrder) return prev;
          setPagination((p) => ({
            ...p,
            totalOrders: Math.max(0, Number(p.totalOrders || 0) - 1),
          }));
          return prev.filter((o) => String(o._id) !== String(removedId));
        });
      },
    },
    {
      enabled: true,
      onReconnect: () => setRefreshKey((k) => k + 1),
    }
  );

  const handleAcceptOrder = async (orderId) => {
    if (acceptingOrderId) return;
    setAcceptingOrderId(orderId);
    setActionBanner(null);

    try {
      const res = await acceptDeliveryOrder(orderId);
      navigate("/delivery/active", {
        state: {
          banner:
            res?.message ||
            "Order claimed successfully. Proceed to restaurant for pickup.",
        },
      });
    } catch (error) {
      const info = getDeliveryErrorInfo(
        error,
        "Could not accept this delivery order."
      );

      if (info.code === "ORDER_ALREADY_ASSIGNED") {
        setActionBanner({
          type: "warning",
          text: "Another delivery partner just claimed this order. Refreshing available queue.",
        });
        setOrders((prev) => prev.filter((item) => item._id !== orderId));
        setRefreshKey((k) => k + 1);
      } else if (info.code === "ACTIVE_DELIVERY_EXISTS") {
        setActionBanner({
          type: "warning",
          text: "You already have an active delivery. Complete it before accepting a new one.",
        });
      } else if (info.code === "PARTNER_OFFLINE") {
        setIsAvailable(false);
        setActionBanner({
          type: "warning",
          text: "You are currently OFFLINE. Go ONLINE from the Dashboard or Profile before accepting orders.",
        });
      } else if (info.code === "SELF_DELIVERY_FORBIDDEN") {
        setActionBanner({
          type: "error",
          text: "You cannot accept your own customer order.",
        });
      } else {
        setActionBanner({
          type: "error",
          text: info.message,
        });
      }
    } finally {
      setAcceptingOrderId(null);
    }
  };

  return (
    <DeliveryLayout
      title="Available Deliveries"
      subtitle="Orders marked Ready for Pickup across CraveCart restaurants"
      onRefresh={() => setRefreshKey((k) => k + 1)}
      refreshing={loading}
      actions={
        <span className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-[#14532D]">
          <span className="h-2 w-2 rounded-full bg-emerald-600" />
          <span>Live Queue</span>
        </span>
      }
    >
      {!isAvailable ? (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-950"
        >
          <div className="flex items-center gap-2.5">
            <FiAlertTriangle size={18} className="shrink-0 text-[#F59E0B]" />
            <span>
              You are currently <strong>OFFLINE</strong>. Switch to ONLINE on your
              dashboard or profile to claim orders.
            </span>
          </div>
          <Link
            to="/delivery"
            className="rounded-xl bg-[#14532D] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#166534]"
          >
            Go Online on Dashboard
          </Link>
        </div>
      ) : null}

      {actionBanner ? (
        <div
          role="alert"
          className={`mb-5 rounded-2xl border px-4 py-3 text-sm font-medium ${
            actionBanner.type === "error"
              ? "border-red-200 bg-red-50 text-[#EF4444]"
              : actionBanner.type === "warning"
                ? "border-amber-200 bg-amber-50 text-amber-900"
                : "border-emerald-200 bg-emerald-50 text-[#14532D]"
          }`}
        >
          {actionBanner.text}
        </div>
      ) : null}

      {loading && orders.length === 0 ? (
        <AvailableQueueSkeleton />
      ) : errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs"
        >
          <h2 className="text-lg font-bold text-[#0F172A]">
            Could not load available orders
          </h2>
          <p className="mt-2 text-sm text-[#64748B]">{errorMessage}</p>
          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="mt-5 cursor-pointer rounded-xl bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
          >
            Try again
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F1F5F9] text-[#14532D]">
            <FiNavigation size={24} aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-bold text-[#0F172A]">
            No ready orders right now
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#64748B]">
            New orders appear here automatically as soon as restaurants mark
            them ready for pickup.
          </p>
          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="mt-5 cursor-pointer rounded-xl bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
          >
            Refresh Queue
          </button>
        </div>
      ) : (
        <>
          <p className="mb-4 text-sm font-semibold text-[#64748B]">
            Showing {orders.length} of {pagination.totalOrders} ready pickup
            request{pagination.totalOrders === 1 ? "" : "s"}
          </p>

          <div className="grid gap-4 md:grid-cols-2">
            {orders.map((order) => {
              const isClaiming = acceptingOrderId === order._id;
              const dropSummary = [
                order.deliveryArea?.area,
                order.deliveryArea?.city,
                order.deliveryArea?.pincode,
              ]
                .filter(Boolean)
                .join(", ");

              return (
                <article
                  key={order._id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-emerald-300 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#16A34A]">
                          {order.orderNumber}
                        </p>
                        <h2 className="mt-1 text-lg font-extrabold text-[#0F172A]">
                          {order.restaurantSnapshot?.name || "Restaurant"}
                        </h2>
                      </div>

                      <div className="rounded-xl bg-emerald-50 px-3 py-1.5 text-right">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#14532D]">
                          Payout
                        </p>
                        <p className="text-base font-black tabular-nums text-[#16A34A]">
                          {formatInr(order.estimatedPayout)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2 rounded-xl bg-[#F8FAFC] p-3.5 text-xs text-[#0F172A]">
                      <p className="flex items-start gap-2">
                        <FiPackage
                          size={14}
                          className="mt-0.5 shrink-0 text-[#14532D]"
                        />
                        <span>
                          <strong className="font-semibold">Pickup:</strong>{" "}
                          {order.restaurantSnapshot?.address ||
                            "Restaurant counter"}
                        </span>
                      </p>
                      <p className="flex items-start gap-2">
                        <FiMapPin
                          size={14}
                          className="mt-0.5 shrink-0 text-[#3B82F6]"
                        />
                        <span>
                          <strong className="font-semibold">Drop Zone:</strong>{" "}
                          {dropSummary || "City zone"}
                        </span>
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-medium text-[#64748B]">
                      <span>{order.itemsCount} item(s)</span>
                      <span>·</span>
                      <span className="font-bold tabular-nums text-[#0F172A]">
                        Order {formatInr(order.bill?.grandTotal)}
                      </span>
                      <span>·</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          order.payment?.method === "cod"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-emerald-100 text-[#14532D]"
                        }`}
                      >
                        {order.payment?.method === "cod"
                          ? "COD Collection"
                          : "Prepaid Online"}
                      </span>
                    </div>
                    <p className="mt-2 text-[11px] text-[#64748B]">
                      Ready since {formatOrderDate(order.createdAt)}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={Boolean(acceptingOrderId) || !isAvailable}
                    onClick={() => handleAcceptOrder(order._id)}
                    className="mt-4 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#14532D] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#166534] focus-visible:outline-2 focus-visible:outline-[#14532D] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isClaiming ? (
                      <>
                        <ClipLoader size={15} color="#FFFFFF" />
                        <span>Claiming Order...</span>
                      </>
                    ) : (
                      <>
                        <FiCheckCircle size={16} aria-hidden="true" />
                        <span>Accept Order</span>
                      </>
                    )}
                  </button>
                </article>
              );
            })}
          </div>

          <Pagination
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            onPageChange={setPage}
            disabled={loading}
            label="Available deliveries pagination"
          />
        </>
      )}
    </DeliveryLayout>
  );
}

export default AvailableDeliveries;
