import { NavLink } from "react-router-dom";
import {
  FiActivity,
  FiClock,
  FiDollarSign,
  FiHome,
  FiNavigation,
  FiUser,
} from "react-icons/fi";

const DELIVERY_NAV_ITEMS = [
  { to: "/delivery", label: "Dashboard", shortLabel: "Home", end: true, icon: FiHome },
  {
    to: "/delivery/available",
    label: "Available Orders",
    shortLabel: "Queue",
    icon: FiNavigation,
  },
  {
    to: "/delivery/active",
    label: "Active Delivery",
    shortLabel: "Active",
    icon: FiActivity,
  },
  {
    to: "/delivery/history",
    label: "Delivery History",
    shortLabel: "History",
    icon: FiClock,
  },
  {
    to: "/delivery/earnings",
    label: "Earnings",
    shortLabel: "Earnings",
    icon: FiDollarSign,
  },
  { to: "/delivery/profile", label: "Profile", shortLabel: "Profile", icon: FiUser },
];

function DeliveryNav({ variant = "sidebar", onNavigate }) {
  if (variant === "bottom") {
    return (
      <nav
        aria-label="Delivery mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur lg:hidden"
      >
        <div className="grid grid-cols-6">
          {DELIVERY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold transition focus-visible:outline-2 focus-visible:outline-[#14532D] ${
                    isActive
                      ? "text-[#14532D]"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  }`
                }
              >
                <Icon size={18} aria-hidden="true" />
                <span className="truncate">{item.shortLabel}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    );
  }

  return (
    <nav aria-label="Delivery portal navigation" className="space-y-1">
      {DELIVERY_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-[#14532D] ${
                isActive
                  ? "bg-[#14532D] text-white shadow-xs"
                  : "text-[#0F172A] hover:bg-[#F1F5F9] hover:text-[#14532D]"
              }`
            }
          >
            <Icon size={18} aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}

export default DeliveryNav;
