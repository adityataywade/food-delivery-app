import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiClock } from "react-icons/fi";
import {
  fetchDeliveryHistory,
  formatInr,
  getDeliveryErrorInfo,
} from "../../api/deliveryApi";
import DeliveryLayout from "../../components/delivery/DeliveryLayout";
import Pagination from "../../components/Pagination";
import { ORDER_STATUS_META, formatOrderDate } from "../../utils/orderFormatting";

function DeliveryHistory() {
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    totalPages: 0,
    totalOrders: 0,
  });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadHistory = async () => {
      setLoading(true);
      setErrorMessage("");
      try {
        const res = await fetchDeliveryHistory(
          { page, limit: 12 },
          { signal: controller.signal }
        );
        if (controller.signal.aborted) return;
        setOrders(res.orders);
        setPagination(res.pagination);
      } catch (error) {
        if (controller.signal.aborted) return;
        const info = getDeliveryErrorInfo(
          error,
          "Unable to load delivery history."
        );
        setErrorMessage(info.message);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadHistory();
    return () => controller.abort();
  }, [page, refreshKey]);

  return (
    <DeliveryLayout
      title="Delivery History"
      subtitle="Archive of your completed CraveCart deliveries"
      onRefresh={() => setRefreshKey((k) => k + 1)}
      refreshing={loading}
    >
      {loading && orders.length === 0 ? (
        <div
          className="space-y-3"
          role="status"
          aria-label="Loading delivery history"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs"
        >
          <h2 className="text-lg font-bold text-[#0F172A]">
            Could not load delivery history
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
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F1F5F9] text-[#14532D]">
            <FiClock size={24} aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-bold text-[#0F172A]">
            No completed deliveries yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#64748B]">
            Once you complete your first delivery, full order and payout details
            will appear here.
          </p>
          <Link
            to="/delivery/available"
            className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
          >
            Browse Available Orders
          </Link>
        </div>
      ) : (
        <>
          <p className="mb-4 text-sm font-semibold text-[#64748B]">
            Showing {orders.length} of {pagination.totalOrders} completed
            deliver{pagination.totalOrders === 1 ? "y" : "ies"}
          </p>

          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-bold uppercase tracking-wider text-[#64748B]">
                <tr>
                  <th className="px-5 py-3.5">Order</th>
                  <th className="px-5 py-3.5">Restaurant</th>
                  <th className="px-5 py-3.5">Delivered At</th>
                  <th className="px-5 py-3.5">Payment</th>
                  <th className="px-5 py-3.5 text-right">Order Amount</th>
                  <th className="px-5 py-3.5 text-right">Earned Payout</th>
                  <th className="px-5 py-3.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => {
                  const statusMeta =
                    ORDER_STATUS_META[order.orderStatus] || {
                      label: "Delivered",
                      badgeClass: "bg-emerald-700 text-white",
                    };
                  const deliveredAt =
                    order.deliveryTiming?.deliveredAt || order.updatedAt;
                  return (
                    <tr key={order._id} className="hover:bg-[#F8FAFC]">
                      <td className="px-5 py-4 font-bold text-[#0F172A]">
                        <Link
                          to={`/delivery/order/${order._id}`}
                          className="text-[#14532D] hover:underline"
                        >
                          {order.orderNumber}
                        </Link>
                      </td>
                      <td className="px-5 py-4 font-medium text-[#0F172A]">
                        {order.restaurantSnapshot?.name || "Restaurant"}
                      </td>
                      <td className="px-5 py-4 text-xs text-[#64748B]">
                        {formatOrderDate(deliveredAt)}
                      </td>
                      <td className="px-5 py-4 text-xs font-semibold text-[#0F172A]">
                        {order.payment?.method === "cod" ? "COD" : "Razorpay"}
                      </td>
                      <td className="px-5 py-4 text-right font-semibold tabular-nums text-[#0F172A]">
                        {formatInr(order.bill?.grandTotal)}
                      </td>
                      <td className="px-5 py-4 text-right font-black tabular-nums text-[#16A34A]">
                        {formatInr(order.deliveryFeeEarned)}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {orders.map((order) => {
              const deliveredAt =
                order.deliveryTiming?.deliveredAt || order.updatedAt;
              return (
                <article
                  key={order._id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/delivery/order/${order._id}`}
                        className="text-xs font-bold uppercase tracking-wider text-[#14532D] hover:underline"
                      >
                        {order.orderNumber}
                      </Link>
                      <h2 className="mt-0.5 text-base font-bold text-[#0F172A]">
                        {order.restaurantSnapshot?.name || "Restaurant"}
                      </h2>
                    </div>
                    <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      Delivered
                    </span>
                  </div>

                  <p className="mt-2 text-xs text-[#64748B]">
                    {formatOrderDate(deliveredAt)} ·{" "}
                    {order.payment?.method === "cod" ? "COD" : "Razorpay"}
                  </p>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                    <span className="text-[#64748B]">
                      Order:{" "}
                      <strong className="tabular-nums text-[#0F172A]">
                        {formatInr(order.bill?.grandTotal)}
                      </strong>
                    </span>
                    <span className="text-sm font-black tabular-nums text-[#16A34A]">
                      +{formatInr(order.deliveryFeeEarned)}
                    </span>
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
            label="Delivery history pagination"
          />
        </>
      )}
    </DeliveryLayout>
  );
}

export default DeliveryHistory;
