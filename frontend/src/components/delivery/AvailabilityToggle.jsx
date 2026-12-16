import { FiAlertCircle, FiPower } from "react-icons/fi";
import { ClipLoader } from "react-spinners";

function AvailabilityToggle({
  isAvailable,
  hasActiveDelivery = false,
  saving = false,
  onToggle,
}) {
  return (
    <section
      aria-label="Partner availability status"
      className={`rounded-2xl border p-5 shadow-xs transition ${
        isAvailable
          ? "border-emerald-200 bg-white"
          : "border-slate-200 bg-white"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span
            className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
              isAvailable
                ? "bg-emerald-100 text-[#16A34A]"
                : "bg-[#F1F5F9] text-[#64748B]"
            }`}
          >
            <FiPower size={20} aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[#0F172A]">
                Duty Status
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-xs font-bold ${
                  isAvailable
                    ? "bg-emerald-100 text-[#14532D]"
                    : "bg-slate-200 text-[#0F172A]"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isAvailable ? "bg-[#16A34A]" : "bg-[#64748B]"
                  }`}
                />
                {isAvailable ? "ONLINE" : "OFFLINE"}
              </span>
            </div>
            <p className="mt-1 text-sm text-[#64748B]">
              {isAvailable
                ? hasActiveDelivery
                  ? "Online. Finish your current delivery before claiming another order."
                  : "Online and eligible to accept ready pickup requests."
                : "Offline. Go online to start accepting new delivery orders."}
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isAvailable}
          disabled={saving}
          onClick={() => onToggle(!isAvailable)}
          className={`inline-flex min-h-11 min-w-36 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-[#14532D] disabled:cursor-not-allowed disabled:opacity-60 ${
            isAvailable
              ? "border border-slate-300 bg-white text-[#0F172A] hover:bg-[#F1F5F9]"
              : "bg-[#14532D] text-white hover:bg-[#166534]"
          }`}
        >
          {saving ? (
            <>
              <ClipLoader
                size={15}
                color={isAvailable ? "#0F172A" : "#FFFFFF"}
              />
              <span>Updating...</span>
            </>
          ) : isAvailable ? (
            "Go Offline"
          ) : (
            "Go Online"
          )}
        </button>
      </div>

      {hasActiveDelivery ? (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900"
        >
          <FiAlertCircle size={15} className="shrink-0 text-[#F59E0B]" />
          <span>
            Active delivery in progress — maximum of 1 active order allowed at a
            time.
          </span>
        </div>
      ) : null}
    </section>
  );
}

export default AvailabilityToggle;
