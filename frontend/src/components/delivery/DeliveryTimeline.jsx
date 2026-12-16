import { FiCheck, FiPackage, FiShoppingBag, FiTruck } from "react-icons/fi";
import { formatOrderDate } from "../../utils/orderFormatting";

const DELIVERY_STEPS = [
  { key: "ready", label: "Ready", icon: FiShoppingBag },
  { key: "picked_up", label: "Picked Up", icon: FiTruck },
  { key: "delivered", label: "Delivered", icon: FiPackage },
];

const ORDER_RANK = {
  ready: 0,
  picked_up: 1,
  delivered: 2,
};

function DeliveryTimeline({ orderStatus, deliveryTiming }) {
  const currentRank =
    orderStatus in ORDER_RANK ? ORDER_RANK[orderStatus] : -1;

  const timestamps = {
    ready: deliveryTiming?.assignedAt,
    picked_up: deliveryTiming?.pickedUpAt,
    delivered: deliveryTiming?.deliveredAt,
  };

  return (
    <div aria-label="Delivery progress timeline" className="py-2">
      <ol className="grid gap-3 sm:grid-cols-3">
        {DELIVERY_STEPS.map((step, index) => {
          const isCompleted =
            orderStatus === "delivered" ? index <= 2 : index < currentRank;
          const isCurrent =
            orderStatus !== "delivered" && index === currentRank;
          const Icon = step.icon;
          const ts = timestamps[step.key];

          return (
            <li
              key={step.key}
              className={`flex items-start gap-3 rounded-xl border p-3.5 transition ${
                isCompleted
                  ? "border-emerald-200 bg-emerald-50/70"
                  : isCurrent
                    ? "border-[#16A34A] bg-white shadow-xs"
                    : "border-slate-200 bg-[#F8FAFC]"
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                  isCompleted
                    ? "bg-[#16A34A] text-white"
                    : isCurrent
                      ? "bg-[#14532D] text-white"
                      : "bg-slate-200 text-[#64748B]"
                }`}
              >
                {isCompleted ? (
                  <FiCheck size={16} aria-hidden="true" />
                ) : (
                  <Icon size={16} aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0">
                <p
                  className={`text-xs font-bold uppercase tracking-wider ${
                    isCompleted || isCurrent
                      ? "text-[#14532D]"
                      : "text-[#64748B]"
                  }`}
                >
                  {step.label}
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {ts
                    ? formatOrderDate(ts)
                    : isCurrent
                      ? "Current step"
                      : "Pending"}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default DeliveryTimeline;
