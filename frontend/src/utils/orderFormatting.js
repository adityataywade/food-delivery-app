export const ORDER_STATUS_META = {
  pending_payment: {
    label: "Awaiting Payment",
    badgeClass: "bg-amber-100 text-amber-900",
  },
  placed: {
    label: "Order Placed",
    badgeClass: "bg-emerald-100 text-emerald-800",
  },
  confirmed: {
    label: "Confirmed",
    badgeClass: "bg-emerald-100 text-emerald-800",
  },
  preparing: {
    label: "Preparing",
    badgeClass: "bg-sky-100 text-sky-800",
  },
  ready: {
    label: "Ready for Pickup",
    badgeClass: "bg-indigo-100 text-indigo-800",
  },
  picked_up: {
    label: "Out for Delivery",
    badgeClass: "bg-purple-100 text-purple-800",
  },
  delivered: {
    label: "Delivered",
    badgeClass: "bg-emerald-700 text-white",
  },
  cancelled: {
    label: "Cancelled",
    badgeClass: "bg-rose-100 text-rose-800",
  },
};

export const PAYMENT_STATUS_META = {
  pending: {
    label: "Pending",
    badgeClass: "bg-amber-100 text-amber-900",
  },
  paid: {
    label: "Paid",
    badgeClass: "bg-emerald-100 text-emerald-800",
  },
  failed: {
    label: "Failed",
    badgeClass: "bg-rose-100 text-rose-800",
  },
  refunded: {
    label: "Refunded",
    badgeClass: "bg-stone-200 text-stone-800",
  },
};

export function formatCurrency(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return "₹0";
  return `₹${num.toLocaleString("en-IN", {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatOrderDate(dateValue) {
  if (!dateValue) return "Date unavailable";
  try {
    return new Date(dateValue).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return "Date unavailable";
  }
}
