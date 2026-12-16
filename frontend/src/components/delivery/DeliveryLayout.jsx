import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { FiLogOut, FiMenu, FiRefreshCw, FiTruck, FiX } from "react-icons/fi";
import apiClient from "../../api/client";
import { resetCartOnLogout } from "../../redux/cartSlice";
import { clearUserData } from "../../redux/userSlice";
import DeliveryNav from "../DeliveryNav";

function getInitials(name) {
  const parts = String(name || "DP")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "DP";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function DeliveryLayout({
  title,
  subtitle,
  actions,
  onRefresh,
  refreshing = false,
  children,
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const dispatch = useDispatch();
  const navigate = useNavigate();
  const userData = useSelector((state) => state.user.userData);

  const partnerName = userData?.fullName || "Delivery Partner";
  const initials = getInitials(partnerName);
  const todayLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await apiClient.get("/api/auth/signout");
    } catch {
      // Ignore network/expired cookie error and clear local state anyway
    } finally {
      dispatch(clearUserData());
      dispatch(resetCartOnLogout());
      setSigningOut(false);
      navigate("/signin", { replace: true });
    }
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop persistent sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col justify-between border-r border-slate-200 bg-white p-5 lg:flex">
        <div>
          <Link
            to="/delivery"
            className="flex items-center gap-2.5 rounded-xl px-2 py-1 focus-visible:outline-2 focus-visible:outline-[#14532D]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#14532D] text-white">
              <FiTruck size={18} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-base font-black tracking-tight text-[#0F172A]">
                CraveCart
              </span>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-[#16A34A]">
                Fleet Partner
              </span>
            </span>
          </Link>

          <div className="mt-6">
            <DeliveryNav variant="sidebar" />
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-200 pt-4">
          <div className="flex items-center gap-3 rounded-xl bg-[#F1F5F9] px-3 py-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#14532D] text-xs font-bold text-white">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#0F172A]">
                {partnerName}
              </p>
              <p className="truncate text-xs text-[#64748B]">
                {userData?.email || "Partner account"}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOut}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition hover:border-red-200 hover:bg-red-50 hover:text-[#EF4444] disabled:opacity-60"
          >
            <FiLogOut size={14} aria-hidden="true" />
            <span>{signingOut ? "Signing out..." : "Sign out"}</span>
          </button>
        </div>
      </aside>

      {/* Tablet/Mobile slide-over drawer */}
      {drawerOpen ? (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Delivery navigation drawer"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col justify-between bg-white p-5 shadow-xl">
            <div>
              <div className="flex items-center justify-between gap-3">
                <Link
                  to="/delivery"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-2.5"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#14532D] text-white">
                    <FiTruck size={18} aria-hidden="true" />
                  </span>
                  <span className="text-base font-black text-[#0F172A]">
                    CraveCart Fleet
                  </span>
                </Link>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setDrawerOpen(false)}
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-[#64748B] hover:bg-slate-100"
                >
                  <FiX size={20} />
                </button>
              </div>

              <div className="mt-6">
                <DeliveryNav
                  variant="sidebar"
                  onNavigate={() => setDrawerOpen(false)}
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4">
              <button
                type="button"
                disabled={signingOut}
                onClick={handleSignOut}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-[#EF4444] hover:bg-red-50 disabled:opacity-60"
              >
                <FiLogOut size={15} aria-hidden="true" />
                <span>{signingOut ? "Signing out..." : "Sign out"}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main wrapper */}
      <div className="flex min-h-screen flex-col pb-20 lg:pl-64 lg:pb-0">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setDrawerOpen(true)}
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-[#0F172A] hover:bg-[#F1F5F9] lg:hidden"
              >
                <FiMenu size={19} />
              </button>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#64748B]">
                  {todayLabel}
                </p>
                <h1 className="truncate text-lg font-extrabold tracking-tight text-[#0F172A] sm:text-2xl">
                  {title}
                </h1>
                {subtitle ? (
                  <p className="hidden truncate text-xs text-[#64748B] sm:block">
                    {subtitle}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {actions}
              {onRefresh ? (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={refreshing}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-[#F1F5F9] disabled:opacity-60"
                >
                  <FiRefreshCw
                    size={14}
                    className={refreshing ? "animate-spin" : ""}
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
              ) : null}

              <Link
                to="/delivery/profile"
                aria-label="Delivery profile"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#14532D] text-xs font-bold text-white lg:hidden"
              >
                {initials}
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>

      <DeliveryNav variant="bottom" />
    </div>
  );
}

export default DeliveryLayout;
