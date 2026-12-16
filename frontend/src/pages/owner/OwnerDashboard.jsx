import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { Link } from "react-router-dom";
import { ClipLoader } from "react-spinners";
import {
  fetchOwnerAnalytics,
  fetchOwnerOrders,
  fetchOwnerRestaurant,
  toggleOwnerRestaurantStatus,
} from "../../api/ownerApi";
import Navbar from "../../components/Navbar";
import OwnerNav from "../../components/OwnerNav";
import { useSocketEvents } from "../../hooks/useSocketEvents";
import {
  ORDER_STATUS_META,
  formatCurrency,
  formatOrderDate,
} from "../../utils/orderFormatting";

function OwnerDashboard() {
  const [restaurant, setRestaurant] = useState(null);
  const [noRestaurant, setNoRestaurant] = useState(false);
  const [analytics, setAnalytics] = useState(null);
  const [recentOrders, setRecentOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [toggling, setToggling] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadDashboard = async () => {
      setLoading(true);
      setErrorMessage("");
      setNoRestaurant(false);

      try {
        const rest = await fetchOwnerRestaurant({ signal: controller.signal });
        if (controller.signal.aborted) return;
        setRestaurant(rest);

        const [stats, ordersRes] = await Promise.all([
          fetchOwnerAnalytics({ signal: controller.signal }),
          fetchOwnerOrders({ page: 1, limit: 5 }, { signal: controller.signal }),
        ]);

        if (!controller.signal.aborted) {
          setAnalytics(stats);
          setRecentOrders(ordersRes.orders);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (isAxiosError(error) && error.response?.status === 404) {
          setNoRestaurant(true);
        } else {
          setErrorMessage(
            error.response?.data?.message ||
              error.message ||
              "Unable to load owner dashboard."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadDashboard();
    return () => controller.abort();
  }, [refreshKey]);

  const handleOwnerOrderSocket = (incoming) => {
    if (!incoming?._id) return;
    setRecentOrders((prev) => {
      const exists = prev.some((o) => o._id === incoming._id);
      if (exists) {
        return prev.map((o) => (o._id === incoming._id ? { ...o, ...incoming } : o));
      }
      return [incoming, ...prev].slice(0, 5);
    });
    fetchOwnerAnalytics()
      .then((stats) => {
        if (stats) setAnalytics(stats);
      })
      .catch(() => {});
  };

  useSocketEvents(
    {
      "order:created": (payload) => handleOwnerOrderSocket(payload?.order),
      "order:statusUpdated": (payload) => handleOwnerOrderSocket(payload?.order),
      "order:assigned": (payload) => handleOwnerOrderSocket(payload?.order),
      "order:pickedUp": (payload) => handleOwnerOrderSocket(payload?.order),
      "order:delivered": (payload) => handleOwnerOrderSocket(payload?.order),
    },
    {
      enabled: Boolean(restaurant?._id),
      onReconnect: () => setRefreshKey((k) => k + 1),
    }
  );

  const handleToggleOpen = async () => {
    if (!restaurant || toggling) return;
    setToggling(true);
    setErrorMessage("");
    try {
      const res = await toggleOwnerRestaurantStatus(!restaurant.isOpen);
      setRestaurant(res.restaurant);
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
          error.message ||
          "Unable to update restaurant status."
      );
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fffaf7] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#e23d28]">
            Partner workspace
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-stone-900 sm:text-3xl">
            Owner Dashboard
          </h1>
        </div>

        <OwnerNav />

        {loading ? (
          <div
            className="rounded-3xl border border-orange-100 bg-white px-6 py-16 text-center"
            role="status"
          >
            <ClipLoader size={28} color="#e23d28" />
            <p className="mt-3 text-sm text-stone-500">
              Loading your restaurant dashboard...
            </p>
          </div>
        ) : noRestaurant ? (
          <div className="rounded-3xl border border-dashed border-orange-200 bg-white px-6 py-14 text-center">
            <h2 className="text-xl font-bold text-stone-900">
              No restaurant assigned yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-stone-500">
              Create your restaurant profile to manage menu items, track orders,
              and view sales analytics.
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
              Dashboard could not load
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
        ) : restaurant ? (
          <div className="space-y-6">
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-orange-100 bg-white p-6 shadow-sm">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="text-xl font-black text-stone-900">
                    {restaurant.name}
                  </h2>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      restaurant.isOpen
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-stone-200 text-stone-700"
                    }`}
                  >
                    {restaurant.isOpen ? "Open for orders" : "Closed"}
                  </span>
                </div>
                <p className="mt-1 text-sm text-stone-500">
                  {Array.isArray(restaurant.cuisine)
                    ? restaurant.cuisine.join(", ")
                    : restaurant.cuisine}{" "}
                  · {restaurant.address}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={toggling}
                  onClick={handleToggleOpen}
                  className={`cursor-pointer rounded-full px-5 py-2 text-sm font-semibold transition disabled:opacity-50 ${
                    restaurant.isOpen
                      ? "border border-stone-300 bg-white text-stone-800 hover:bg-stone-50"
                      : "bg-emerald-700 text-white hover:bg-emerald-800"
                  }`}
                >
                  {toggling
                    ? "Updating..."
                    : restaurant.isOpen
                      ? "Close Restaurant"
                      : "Open Restaurant"}
                </button>
                <Link
                  to="/owner/menu"
                  className="rounded-full bg-[#fff4ee] px-5 py-2 text-sm font-semibold text-[#e23d28] hover:bg-orange-100"
                >
                  Manage Menu
                </Link>
                <Link
                  to="/owner/reviews"
                  className="rounded-full border border-orange-200 bg-white px-5 py-2 text-sm font-semibold text-stone-700 hover:border-[#e23d28] hover:text-[#e23d28]"
                >
                  Customer Reviews
                </Link>
              </div>
            </section>

            {analytics && (
              <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                    Today&apos;s Orders
                  </p>
                  <p className="mt-2 text-2xl font-black text-stone-900">
                    {analytics.todayOrders}
                  </p>
                </div>
                <div className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                    Active Orders
                  </p>
                  <p className="mt-2 text-2xl font-black text-[#e23d28]">
                    {analytics.activeOrders}
                  </p>
                </div>
                <div className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                    Completed Revenue
                  </p>
                  <p className="mt-2 text-2xl font-black text-emerald-700">
                    {formatCurrency(analytics.completedRevenue)}
                  </p>
                </div>
                <div className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                    Pending COD Revenue
                  </p>
                  <p className="mt-2 text-2xl font-black text-amber-700">
                    {formatCurrency(analytics.pendingCodRevenue)}
                  </p>
                </div>
              </section>
            )}

            <section className="rounded-3xl border border-orange-100 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-stone-900">
                  Recent Incoming Orders
                </h2>
                <Link
                  to="/owner/orders"
                  className="text-sm font-semibold text-[#e23d28] hover:underline"
                >
                  View all orders
                </Link>
              </div>

              {recentOrders.length === 0 ? (
                <p className="py-6 text-center text-sm text-stone-500">
                  No orders received yet.
                </p>
              ) : (
                <ul className="divide-y divide-orange-100">
                  {recentOrders.map((order) => {
                    const meta = ORDER_STATUS_META[order.orderStatus] || {
                      label: order.orderStatus,
                      badgeClass: "bg-stone-100 text-stone-800",
                    };
                    return (
                      <li
                        key={order._id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div>
                          <Link
                            to={`/owner/orders/${order._id}`}
                            className="font-bold text-stone-900 hover:text-[#e23d28]"
                          >
                            {order.orderNumber}
                          </Link>
                          <p className="text-xs text-stone-500">
                            {formatOrderDate(order.createdAt)} ·{" "}
                            {(order.items || []).length} item(s) ·{" "}
                            {formatCurrency(order.bill?.grandTotal)}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        ) : null}
      </main>
    </div>
  );
}

export default OwnerDashboard;
