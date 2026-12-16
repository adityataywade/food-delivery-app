import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  FiCheckCircle,
  FiDollarSign,
  FiInfo,
  FiPackage,
  FiTrendingUp,
} from "react-icons/fi";
import {
  fetchDeliveryEarnings,
  formatInr,
  getDeliveryErrorInfo,
} from "../../api/deliveryApi";
import DeliveryLayout from "../../components/delivery/DeliveryLayout";
import { formatOrderDate } from "../../utils/orderFormatting";

function DeliveryEarnings() {
  const [earnings, setEarnings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadEarnings = async () => {
      setLoading(true);
      setErrorMessage("");
      try {
        const data = await fetchDeliveryEarnings({ signal: controller.signal });
        if (!controller.signal.aborted) {
          setEarnings(data);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const info = getDeliveryErrorInfo(
          error,
          "Unable to load delivery earnings."
        );
        setErrorMessage(info.message);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadEarnings();
    return () => controller.abort();
  }, [refreshKey]);

  const totalDeliveries = Number(earnings?.totalDeliveries || 0);
  const totalEarnings = Number(earnings?.totalEarnings || 0);
  const avgPerDelivery =
    totalDeliveries > 0 ? totalEarnings / totalDeliveries : 0;

  return (
    <DeliveryLayout
      title="Delivery Earnings"
      subtitle="Server-verified payouts from completed deliveries"
      onRefresh={() => setRefreshKey((k) => k + 1)}
      refreshing={loading}
    >
      {loading && !earnings ? (
        <div
          className="space-y-6"
          role="status"
          aria-label="Loading delivery earnings"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
              />
            ))}
          </div>
          <div className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white p-6" />
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs"
        >
          <h2 className="text-lg font-bold text-[#0F172A]">
            Could not load earnings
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
      ) : earnings ? (
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#14532D]">
                <span>Today&apos;s Earnings</span>
                <FiDollarSign size={16} className="text-[#16A34A]" />
              </div>
              <p className="mt-3 text-3xl font-black tabular-nums text-[#0F172A]">
                {formatInr(earnings.todayEarnings)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                {earnings.todayDeliveries} completed today
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#64748B]">
                <span>Total Earnings</span>
                <FiCheckCircle size={16} className="text-[#16A34A]" />
              </div>
              <p className="mt-3 text-3xl font-black tabular-nums text-[#0F172A]">
                {formatInr(earnings.totalEarnings)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Cumulative verified payouts
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#64748B]">
                <span>Completed Deliveries</span>
                <FiPackage size={16} className="text-[#14532D]" />
              </div>
              <p className="mt-3 text-3xl font-black tabular-nums text-[#0F172A]">
                {totalDeliveries}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Only delivered orders count
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#64748B]">
                <span>Avg / Delivery</span>
                <FiTrendingUp size={16} className="text-[#3B82F6]" />
              </div>
              <p className="mt-3 text-3xl font-black tabular-nums text-[#0F172A]">
                {formatInr(avgPerDelivery)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Base payout {formatInr(earnings.payoutPerDelivery)}
              </p>
            </div>
          </section>

          <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs text-[#64748B] shadow-xs">
            <FiInfo
              size={16}
              className="mt-0.5 shrink-0 text-[#3B82F6]"
              aria-hidden="true"
            />
            <p className="leading-5">
              Payouts are calculated on the backend using the configured base
              payout (currently{" "}
              <strong className="tabular-nums text-[#0F172A]">
                {formatInr(earnings.payoutPerDelivery)}
              </strong>{" "}
              per completed delivery), independent of customer free-delivery
              promotions. Cancelled and active in-flight orders are excluded
              until delivery completion.
            </p>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Recent Payout Ledger
              </h2>
              <Link
                to="/delivery/history"
                className="text-xs font-bold text-[#14532D] hover:underline"
              >
                View all history &rarr;
              </Link>
            </div>

            {!earnings.recentDeliveries ||
            earnings.recentDeliveries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-6 py-10 text-center">
                <p className="text-sm font-medium text-[#64748B]">
                  No completed deliveries in your payout ledger yet.
                </p>
                <Link
                  to="/delivery/available"
                  className="mt-4 inline-block rounded-xl bg-[#14532D] px-5 py-2 text-xs font-bold text-white"
                >
                  Find Available Orders
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-[#64748B]">
                      <th className="py-2.5 pr-4">Order</th>
                      <th className="py-2.5 pr-4">Restaurant</th>
                      <th className="py-2.5 pr-4">Delivered At</th>
                      <th className="py-2.5 pr-4">Method</th>
                      <th className="py-2.5 pr-4 text-right">Order Total</th>
                      <th className="py-2.5 text-right">Payout Earned</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {earnings.recentDeliveries.map((entry) => (
                      <tr key={entry._id}>
                        <td className="py-3 pr-4 font-bold text-[#14532D]">
                          <Link
                            to={`/delivery/order/${entry._id}`}
                            className="hover:underline"
                          >
                            {entry.orderNumber}
                          </Link>
                        </td>
                        <td className="py-3 pr-4 font-medium text-[#0F172A]">
                          {entry.restaurantName || "Restaurant"}
                        </td>
                        <td className="py-3 pr-4 text-xs text-[#64748B]">
                          {formatOrderDate(entry.deliveredAt)}
                        </td>
                        <td className="py-3 pr-4 text-xs font-semibold text-[#0F172A]">
                          {entry.paymentMethod === "cod" ? "COD" : "Razorpay"}
                        </td>
                        <td className="py-3 pr-4 text-right tabular-nums text-[#64748B]">
                          {formatInr(entry.grandTotal)}
                        </td>
                        <td className="py-3 text-right font-black tabular-nums text-[#16A34A]">
                          +{formatInr(entry.deliveryFeeEarned)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </DeliveryLayout>
  );
}

export default DeliveryEarnings;
