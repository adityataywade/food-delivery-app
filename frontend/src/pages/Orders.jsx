import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link, Navigate } from "react-router-dom";
import { FiArrowRight, FiPackage } from "react-icons/fi";
import { ClipLoader } from "react-spinners";
import { fetchMyOrders } from "../api/orderApi";
import Navbar from "../components/Navbar";
import Pagination from "../components/Pagination";
import { useSocketEvents } from "../hooks/useSocketEvents";
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  formatCurrency,
  formatOrderDate,
} from "../utils/orderFormatting";

function Orders() {
  const { userData, authLoading } = useSelector((state) => state.user);

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    limit: 10,
    totalOrders: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!userData?._id) return;
    const controller = new AbortController();

    const loadOrders = async () => {
      setLoading(true);
      setErrorMessage("");
      try {
        const res = await fetchMyOrders(
          { page, limit: 10 },
          { signal: controller.signal }
        );
        if (!controller.signal.aborted) {
          setOrders(res.orders);
          setPagination(res.pagination);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setErrorMessage(
            error.response?.data?.message ||
              error.message ||
              "Unable to load your orders."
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
  }, [userData?._id, page, retryCount]);

  const applySocketOrderUpdate = (incomingOrder) => {
    if (!incomingOrder?._id) return;
    setOrders((prev) => {
      const idx = prev.findIndex((o) => o._id === incomingOrder._id);
      if (idx === -1) return prev;
      const next = [...prev];
      next[idx] = { ...next[idx], ...incomingOrder };
      return next;
    });
  };

  useSocketEvents(
    {
      "order:created": (payload) => {
        const incoming = payload?.order;
        if (!incoming?._id || page !== 1) return;
        setOrders((prev) =>
          prev.some((o) => o._id === incoming._id) ? prev : [incoming, ...prev]
        );
      },
      "order:statusUpdated": (payload) => applySocketOrderUpdate(payload?.order),
      "order:assigned": (payload) => applySocketOrderUpdate(payload?.order),
      "order:pickedUp": (payload) => applySocketOrderUpdate(payload?.order),
      "order:delivered": (payload) => applySocketOrderUpdate(payload?.order),
    },
    {
      enabled: Boolean(userData?._id),
      onReconnect: () => setRetryCount((c) => c + 1),
    }
  );

  if (!authLoading && !userData) {
    return <Navigate to="/signin" replace />;
  }

  return (
    <div className="min-h-screen bg-[#fffaf7] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#e23d28]">
              Order history
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-stone-900 sm:text-3xl">
              My Orders
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {userData?.role === "user" && (
              <Link
                to="/reviews"
                className="rounded-full border border-orange-200 bg-white px-4 py-2 text-sm font-semibold text-stone-700 transition hover:border-[#e23d28] hover:text-[#e23d28]"
              >
                My Reviews
              </Link>
            )}
            <Link
              to="/"
              className="rounded-full border border-orange-200 bg-white px-4 py-2 text-sm font-semibold text-stone-700 transition hover:border-[#e23d28] hover:text-[#e23d28]"
            >
              Browse restaurants
            </Link>
          </div>
        </div>

        {authLoading || loading ? (
          <div
            className="rounded-3xl border border-orange-100 bg-white px-6 py-14 text-center"
            role="status"
          >
            <ClipLoader size={28} color="#e23d28" />
            <p className="mt-3 text-sm text-stone-500">Loading your orders...</p>
          </div>
        ) : errorMessage ? (
          <div
            role="alert"
            className="rounded-3xl border border-red-200 bg-white px-6 py-12 text-center"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Could not load orders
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
        ) : orders.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-orange-200 bg-white px-6 py-16 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#fff4ee] text-[#e23d28]">
              <FiPackage size={28} />
            </span>
            <h2 className="mt-4 text-xl font-bold text-stone-900">
              No orders placed yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-stone-500">
              When you place an order, you can track its status and review bill
              details here.
            </p>
            <Link
              to="/"
              className="mt-6 inline-block rounded-full bg-[#e23d28] px-6 py-2.5 text-sm font-semibold text-white"
            >
              Explore restaurants
            </Link>
          </div>
        ) : (
          <>
            <ul className="space-y-4">
              {orders.map((order) => {
                const statusMeta =
                  ORDER_STATUS_META[order.orderStatus] || {
                    label: order.orderStatus,
                    badgeClass: "bg-stone-100 text-stone-800",
                  };
                const payMeta =
                  PAYMENT_STATUS_META[order.payment?.status] || {
                    label: order.payment?.status || "pending",
                    badgeClass: "bg-stone-100 text-stone-800",
                  };

                return (
                  <li
                    key={order._id}
                    className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm transition hover:shadow-md"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-orange-100 pb-4">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-stone-400">
                          {order.orderNumber} · {formatOrderDate(order.createdAt)}
                        </p>
                        <h2 className="mt-1 text-lg font-bold text-stone-900">
                          {order.restaurantSnapshot?.name || "Restaurant"}
                        </h2>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${payMeta.badgeClass}`}
                        >
                          {order.payment?.method === "cod" ? "COD" : "Razorpay"} ·{" "}
                          {payMeta.label}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                      <div className="text-sm text-stone-600">
                        <p className="line-clamp-1">
                          {(order.items || [])
                            .map((item) => `${item.name} × ${item.quantity}`)
                            .join(", ")}
                        </p>
                        <p className="mt-1 font-bold text-stone-900">
                          Total: {formatCurrency(order.bill?.grandTotal)}
                        </p>
                      </div>

                      <Link
                        to={`/orders/${order._id}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#fff4ee] px-4 py-2 text-sm font-semibold text-[#e23d28] transition hover:bg-orange-100"
                      >
                        View details
                        <FiArrowRight size={15} />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>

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
    </div>
  );
}

export default Orders;
