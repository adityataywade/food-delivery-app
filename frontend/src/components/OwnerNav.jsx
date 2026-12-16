import { NavLink } from "react-router-dom";

const OWNER_TABS = [
  { to: "/owner", label: "Dashboard", end: true },
  { to: "/owner/restaurant", label: "Restaurant" },
  { to: "/owner/menu", label: "Menu" },
  { to: "/owner/orders", label: "Orders" },
  { to: "/owner/reviews", label: "Reviews" },
  { to: "/owner/analytics", label: "Analytics" },
];

function OwnerNav() {
  return (
    <nav
      aria-label="Owner portal navigation"
      className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-orange-100 bg-white p-2 shadow-sm"
    >
      {OWNER_TABS.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) =>
            `rounded-xl px-4 py-2 text-sm font-semibold transition ${
              isActive
                ? "bg-[#e23d28] text-white"
                : "text-stone-700 hover:bg-orange-50 hover:text-[#e23d28]"
            }`
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}

export default OwnerNav;
