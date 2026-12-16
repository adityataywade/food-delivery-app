import { FiStar } from "react-icons/fi";

function RatingSummaryCard({
  summary,
  selectedRating = "all",
  onSelectRating = null,
}) {
  const average = Number(summary?.averageRating) || 0;
  const total = Number(summary?.reviewCount) || 0;
  const distribution = summary?.distribution || {};

  return (
    <div className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-center">
        <div className="flex items-center gap-4 border-b border-orange-100 pb-4 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-6">
          <div className="flex h-20 w-20 flex-col items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-sm">
            <span className="flex items-center gap-1 text-2xl font-black leading-none">
              {total > 0 ? average.toFixed(1) : "New"}
            </span>
            <span className="mt-1 flex items-center gap-0.5 text-[11px] font-semibold text-emerald-100">
              <FiStar className="fill-current" size={11} aria-hidden="true" />
              out of 5
            </span>
          </div>
          <div>
            <p className="text-base font-bold text-stone-900">
              {total === 0
                ? "No ratings yet"
                : `${total} ${total === 1 ? "verified review" : "verified reviews"}`}
            </p>
            <p className="mt-1 text-xs text-stone-500">
              Based on delivered customer orders
            </p>
          </div>
        </div>

        <div className="space-y-2" aria-label="Rating distribution">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = Number(distribution[star]) || 0;
            const percent = total > 0 ? Math.round((count / total) * 100) : 0;
            const isActive = String(selectedRating) === String(star);

            const content = (
              <>
                <span className="flex w-10 shrink-0 items-center justify-end gap-1 text-xs font-bold text-stone-700">
                  {star}
                  <FiStar
                    size={11}
                    aria-hidden="true"
                    className="fill-amber-400 text-amber-500"
                  />
                </span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-orange-50">
                  <div
                    className={`h-full rounded-full transition-all ${
                      star >= 4
                        ? "bg-emerald-600"
                        : star === 3
                          ? "bg-amber-400"
                          : "bg-rose-500"
                    }`}
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <span className="w-10 shrink-0 text-right text-xs font-medium text-stone-500">
                  {count}
                </span>
              </>
            );

            if (onSelectRating) {
              return (
                <button
                  key={star}
                  type="button"
                  onClick={() =>
                    onSelectRating(isActive ? "all" : String(star))
                  }
                  aria-pressed={isActive}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-1 text-left transition ${
                    isActive
                      ? "bg-[#fff4ee] ring-1 ring-[#e23d28]"
                      : "hover:bg-orange-50/70"
                  }`}
                >
                  {content}
                </button>
              );
            }

            return (
              <div key={star} className="flex items-center gap-3 px-2 py-0.5">
                {content}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default RatingSummaryCard;
