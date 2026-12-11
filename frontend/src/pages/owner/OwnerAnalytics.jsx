import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { Link } from "react-router-dom";
import { ClipLoader } from "react-spinners";
import { fetchOwnerAnalytics } from "../../api/ownerApi";
import Navbar from "../../components/Navbar";
import OwnerNav from "../../components/OwnerNav";
import { formatCurrency } from "../../utils/orderFormatting";

function OwnerAnalytics() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [noRestaurant, setNoRestaurant] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadAnalytics = async () => {
      setLoading(true);
      setErrorMessage("");
      setNoRestaurant(false);

      try {
        const data = await fetchOwnerAnalytics({ signal: controller.signal });
        if (!controller.signal.aborted) {
          setAnalytics(data);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (isAxiosError(error) && error.response?.status === 404) {
          setNoRestaurant(true);
        } else {
          setErrorMessage(
            error.response?.data?.message ||
              error.message ||
              "Unable to load restaurant analytics."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadAnalytics();
    return () => controller.abort();
  }, [refreshKey]);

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
              Restaurant Analytics
            </h1>
          </div>

          {!noRestaurant ? (
            <button
              type="button"
              onClick={() => setRefreshKey((k) => k + 1)}
              className="cursor-pointer rounded-full border border-orange-200 bg-white px-4 py-2 text-xs font-semibold text-[#c83120] hover:bg-orange-50"
            >
              Refresh metrics
            </button>
          ) : null}
        </div>

        <OwnerNav />

        {loading ? (
          <div
            className="rounded-3xl border border-orange-100 bg-white px-6 py-16 text-center"
            role="status"
          >
            <ClipLoader size={28} color="#e23d28" />
            <p className="mt-3 text-sm text-stone-500">
              Calculating analytics...
            </p>
          </div>
        ) : noRestaurant ? (
          <div className="rounded-3xl border border-dashed border-orange-200 bg-white px-6 py-14 text-center">
            <h2 className="text-xl font-bold text-stone-900">
              Create your restaurant first
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-stone-500">
              Set up your restaurant profile to track orders and sales analytics.
            </p>
            <Link
              to="/owner/restaurant"
              className="mt-6 inline-block rounded-full bg-[#e23d28] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#c83120]"
            >
              Set up restaurant
            </Link>
          </div>
        ) : errorMessage ? (
          <div
            role="alert"
            className="rounded-3xl border border-red-200 bg-white px-6 py-12 text-center"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Could not load analytics
            </h2>
            <p className="mt-2 text-sm text-stone-600">{errorMessage}</p>
            <button
              type="button"
              onClick={() => setRefreshKey((k) => k + 1)}
              className="mt-5 cursor-pointer rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Try again
            </button>
          </div>
        ) : analytics ? (
          <div className="space-y-6">
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
                  Total Orders
                </p>
                <p className="mt-2 text-2xl font-black text-stone-900">
                  {analytics.totalOrders}
                </p>
              </div>
              <div className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
                  Today&apos;s Orders
                </p>
                <p className="mt-2 text-2xl font-black text-stone-900">
                  {analytics.todayOrders}
                </p>
              </div>
              <div className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
                  Active Orders
                </p>
                <p className="mt-2 text-2xl font-black text-amber-700">
                  {analytics.activeOrders}
                </p>
              </div>
              <div className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
                  Completed Orders
                </p>
                <p className="mt-2 text-2xl font-black text-emerald-700">
                  {analytics.completedOrders}
                </p>
              </div>
              <div className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
                  Cancelled Orders
                </p>
                <p className="mt-2 text-2xl font-black text-red-700">
                  {analytics.cancelledOrders}
                </p>
              </div>
            </section>

            <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-3xl border border-emerald-100 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">
                  Completed Paid Revenue
                </p>
                <p className="mt-2 text-2xl font-black text-stone-900">
                  {formatCurrency(analytics.completedRevenue)}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Settled Razorpay &amp; paid COD orders
                </p>
              </div>

              <div className="rounded-3xl border border-amber-100 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-amber-700">
                  Pending COD Revenue
                </p>
                <p className="mt-2 text-2xl font-black text-stone-900">
                  {formatCurrency(analytics.pendingCodRevenue)}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Active COD orders awaiting collection
                </p>
              </div>

              <div className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-[#e23d28]">
                  Total Eligible Sales
                </p>
                <p className="mt-2 text-2xl font-black text-stone-900">
                  {formatCurrency(analytics.totalSales)}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Paid revenue + pending COD sales
                </p>
              </div>

              <div className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
                  Average Order Value
                </p>
                <p className="mt-2 text-2xl font-black text-stone-900">
                  {formatCurrency(analytics.averageOrderValue)}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Across eligible non-cancelled orders
                </p>
              </div>
            </section>

            <section className="rounded-3xl border border-orange-100 bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-lg font-bold text-stone-900">
                Popular Menu Items
              </h2>

              {!analytics.popularItems || analytics.popularItems.length === 0 ? (
                <p className="text-sm text-stone-500">
                  No eligible order data yet to rank popular dishes.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 text-xs font-bold uppercase tracking-wide text-stone-500">
                        <th className="py-2 pr-4">Dish</th>
                        <th className="py-2 pr-4">Units Sold</th>
                        <th className="py-2 pr-4">Orders</th>
                        <th className="py-2 text-right">Item Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {analytics.popularItems.map((item, idx) => (
                        <tr key={`${item.foodId || item.name}-${idx}`}>
                          <td className="py-3 pr-4 font-semibold text-stone-900">
                            {item.name}
                          </td>
                          <td className="py-3 pr-4 text-stone-700">
                            {item.totalQuantity}
                          </td>
                          <td className="py-3 pr-4 text-stone-700">
                            {item.orderCount}
                          </td>
                          <td className="py-3 text-right font-bold text-stone-900">
                            {formatCurrency(item.totalRevenue)}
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
      </main>
    </div>
  );
}

export default OwnerAnalytics;
