import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  FiArrowRight,
  FiCheckCircle,
  FiClock,
  FiDollarSign,
  FiMapPin,
  FiNavigation,
  FiPackage,
  FiTruck,
} from "react-icons/fi";
import {
  fetchDeliveryDashboard,
  fetchDeliveryEarnings,
  formatInr,
  getDeliveryErrorInfo,
  updateDeliveryProfile,
} from "../../api/deliveryApi";
import AvailabilityToggle from "../../components/delivery/AvailabilityToggle";
import DeliveryLayout from "../../components/delivery/DeliveryLayout";
import { useSocketEvents } from "../../hooks/useSocketEvents";
import { ORDER_STATUS_META, formatOrderDate } from "../../utils/orderFormatting";

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading dashboard">
      <div className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white p-5" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
          />
        ))}
      </div>
      <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white p-6" />
    </div>
  );
}

function DeliveryDashboard() {
  const userData = useSelector((state) => state.user.userData);
  const [dashboard, setDashboard] = useState(null);
  const [recentDeliveries, setRecentDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [toggling, setToggling] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadDashboard = async () => {
      setLoading(true);
      setErrorMessage("");
      try {
        const [dashData, earningsData] = await Promise.all([
          fetchDeliveryDashboard({ signal: controller.signal }),
          fetchDeliveryEarnings({ signal: controller.signal }).catch(() => null),
        ]);
        if (controller.signal.aborted) return;
        setDashboard(dashData);
        setRecentDeliveries(
          Array.isArray(earningsData?.recentDeliveries)
            ? earningsData.recentDeliveries.slice(0, 5)
            : []
        );
      } catch (error) {
        if (controller.signal.aborted) return;
        const info = getDeliveryErrorInfo(
          error,
          "Unable to load delivery dashboard."
        );
        setErrorMessage(info.message);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadDashboard();
    return () => controller.abort();
  }, [refreshKey]);

  useSocketEvents(
    {
      "delivery:availableOrder": () => {
        fetchDeliveryDashboard()
          .then((dash) => dash && setDashboard(dash))
          .catch(() => {});
      },
      "delivery:orderRemoved": () => {
        fetchDeliveryDashboard()
          .then((dash) => dash && setDashboard(dash))
          .catch(() => {});
      },
      "order:assigned": () => setRefreshKey((k) => k + 1),
      "order:pickedUp": (payload) => {
        const incoming = payload?.order;
        if (!incoming?._id) return;
        setDashboard((prev) =>
          prev?.activeOrder?._id === incoming._id
            ? { ...prev, activeOrder: { ...prev.activeOrder, ...incoming } }
            : prev
        );
      },
      "order:delivered": () => setRefreshKey((k) => k + 1),
      "order:statusUpdated": () => setRefreshKey((k) => k + 1),
    },
    {
      enabled: Boolean(userData?._id),
      onReconnect: () => setRefreshKey((k) => k + 1),
    }
  );

  const handleToggleAvailability = async (nextAvailable) => {
    if (toggling) return;
    setToggling(true);
    setActionError("");
    try {
      const res = await updateDeliveryProfile({ isAvailable: nextAvailable });
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              isAvailable: Boolean(res?.user?.deliveryProfile?.isAvailable),
            }
          : prev
      );
    } catch (error) {
      const info = getDeliveryErrorInfo(
        error,
        "Unable to update duty availability."
      );
      setActionError(info.message);
    } finally {
      setToggling(false);
    }
  };

  const partnerName = userData?.fullName || "Delivery Partner";
  const activeOrder = dashboard?.activeOrder || null;
  const activeStatusMeta = activeOrder
    ? ORDER_STATUS_META[activeOrder.orderStatus] || {
        label: activeOrder.orderStatus,
        badgeClass: "bg-slate-100 text-[#0F172A]",
      }
    : null;

  return (
    <DeliveryLayout
      title={`${getGreeting()}, ${partnerName}`}
      subtitle="CraveCart Delivery Partner Command Center"
      onRefresh={() => setRefreshKey((k) => k + 1)}
      refreshing={loading}
    >
      {actionError ? (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[#EF4444]"
        >
          {actionError}
        </div>
      ) : null}

      {loading && !dashboard ? (
        <DashboardSkeleton />
      ) : errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs"
        >
          <h2 className="text-lg font-bold text-[#0F172A]">
            Dashboard could not load
          </h2>
          <p className="mt-2 text-sm text-[#64748B]">{errorMessage}</p>
          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="mt-5 cursor-pointer rounded-xl bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166534]"
          >
            Try again
          </button>
        </div>
      ) : dashboard ? (
        <div className="space-y-6">
          <AvailabilityToggle
            isAvailable={Boolean(dashboard.isAvailable)}
            hasActiveDelivery={Boolean(dashboard.hasActiveDelivery)}
            saving={toggling}
            onToggle={handleToggleAvailability}
          />

          {/* KPI Metric Cards */}
          <section
            aria-label="Delivery metrics summary"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
          >
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#64748B]">
                <span>Today&apos;s Earnings</span>
                <FiDollarSign className="text-[#16A34A]" size={16} />
              </div>
              <p className="mt-3 text-2xl font-black tabular-nums text-[#0F172A]">
                {formatInr(dashboard.todayEarnings)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                {dashboard.todayDeliveries} delivered today
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#64748B]">
                <span>Total Earnings</span>
                <FiCheckCircle className="text-[#14532D]" size={16} />
              </div>
              <p className="mt-3 text-2xl font-black tabular-nums text-[#0F172A]">
                {formatInr(dashboard.totalEarnings)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Base payout {formatInr(dashboard.payoutPerDelivery)}/order
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#64748B]">
                <span>Completed</span>
                <FiPackage className="text-[#16A34A]" size={16} />
              </div>
              <p className="mt-3 text-2xl font-black tabular-nums text-[#0F172A]">
                {dashboard.totalDeliveries}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Total completed deliveries
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#64748B]">
                <span>Available Queue</span>
                <FiNavigation className="text-[#3B82F6]" size={16} />
              </div>
              <p className="mt-3 text-2xl font-black tabular-nums text-[#0F172A]">
                {dashboard.availableOrdersCount}
              </p>
              <Link
                to="/delivery/available"
                className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#16A34A] hover:underline"
              >
                View ready orders <FiArrowRight size={12} />
              </Link>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:col-span-2 lg:col-span-1">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#64748B]">
                <span>Active Delivery</span>
                <FiTruck
                  className={
                    dashboard.hasActiveDelivery
                      ? "text-[#F59E0B]"
                      : "text-[#64748B]"
                  }
                  size={16}
                />
              </div>
              <p className="mt-3 text-2xl font-black text-[#0F172A]">
                {dashboard.hasActiveDelivery ? "1 Active" : "Idle"}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                {dashboard.hasActiveDelivery
                  ? "Delivery in progress"
                  : "Ready to accept orders"}
              </p>
            </div>
          </section>

          {/* Active Delivery Card */}
          <section
            aria-label="Current active delivery"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Current Active Delivery
                </h2>
                <p className="text-xs text-[#64748B]">
                  Live status of your assigned delivery order
                </p>
              </div>
              {activeOrder ? (
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${activeStatusMeta.badgeClass}`}
                >
                  {activeStatusMeta.label}
                </span>
              ) : null}
            </div>

            {activeOrder ? (
              <div className="mt-5 grid gap-5 md:grid-cols-3">
                <div className="space-y-1.5 md:col-span-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#16A34A]">
                    {activeOrder.orderNumber}
                  </p>
                  <h3 className="text-xl font-black text-[#0F172A]">
                    {activeOrder.restaurantSnapshot?.name || "Restaurant"}
                  </h3>
                  <p className="flex items-start gap-2 text-sm text-[#64748B]">
                    <FiMapPin
                      size={16}
                      className="mt-0.5 shrink-0 text-[#14532D]"
                    />
                    <span>
                      Drop:{" "}
                      {[
                        activeOrder.deliveryAddress?.area,
                        activeOrder.deliveryAddress?.city,
                        activeOrder.deliveryAddress?.pincode,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center gap-4 pt-2 text-sm">
                    <span className="font-bold tabular-nums text-[#0F172A]">
                      Order Total: {formatInr(activeOrder.bill?.grandTotal)}
                    </span>
                    <span className="rounded-full bg-[#F1F5F9] px-3 py-0.5 text-xs font-semibold text-[#0F172A]">
                      {activeOrder.payment?.method === "cod"
                        ? "Cash on Delivery"
                        : "Razorpay · Paid"}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col justify-center gap-2.5 sm:flex-row md:flex-col">
                  <Link
                    to="/delivery/active"
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166534]"
                  >
                    Manage Delivery <FiArrowRight size={15} />
                  </Link>
                  <Link
                    to={`/delivery/order/${activeOrder._id}`}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:bg-[#F1F5F9]"
                  >
                    View Order Details
                  </Link>
                </div>
              </div>
            ) : (
              <div className="py-10 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F1F5F9] text-[#14532D]">
                  <FiNavigation size={24} aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-base font-bold text-[#0F172A]">
                  No active delivery right now
                </h3>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-[#64748B]">
                  {dashboard.isAvailable
                    ? "Check the available ready-order queue to claim your next delivery."
                    : "Switch your duty status to ONLINE above, then browse available orders."}
                </p>
                <Link
                  to="/delivery/available"
                  className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166534]"
                >
                  Browse Available Orders ({dashboard.availableOrdersCount})
                </Link>
              </div>
            )}
          </section>

          {/* Recent Completed Deliveries */}
          <section
            aria-label="Recent completed deliveries"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Recent Activity
                </h2>
                <p className="text-xs text-[#64748B]">
                  Latest completed deliveries settled on your account
                </p>
              </div>
              <Link
                to="/delivery/history"
                className="text-xs font-bold text-[#14532D] hover:underline"
              >
                Full history &rarr;
              </Link>
            </div>

            {recentDeliveries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-8 text-center">
                <FiClock
                  size={20}
                  className="mx-auto text-[#64748B]"
                  aria-hidden="true"
                />
                <p className="mt-2 text-sm font-medium text-[#64748B]">
                  No completed deliveries recorded yet.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentDeliveries.map((item) => (
                  <li
                    key={item._id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#0F172A]">
                        {item.restaurantName || "Restaurant"} ·{" "}
                        <span className="font-semibold text-[#64748B]">
                          {item.orderNumber}
                        </span>
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {formatOrderDate(item.deliveredAt)} ·{" "}
                        {item.paymentMethod === "cod" ? "COD" : "Razorpay"}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold tabular-nums text-[#16A34A]">
                        +{formatInr(item.deliveryFeeEarned)}
                      </p>
                      <p className="text-xs tabular-nums text-[#64748B]">
                        Order {formatInr(item.grandTotal)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </DeliveryLayout>
  );
}

export default DeliveryDashboard;
