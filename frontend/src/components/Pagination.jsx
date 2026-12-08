import { FiChevronLeft, FiChevronRight } from "react-icons/fi";

function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  disabled = false,
  label = "Pagination",
}) {
  if (!totalPages || totalPages <= 1) {
    return null;
  }

  const canGoPrev = !disabled && currentPage > 1;
  const canGoNext = !disabled && currentPage < totalPages;

  return (
    <nav
      aria-label={label}
      className="mt-8 flex items-center justify-between gap-4 rounded-2xl border border-orange-100 bg-white px-4 py-3 sm:px-6"
    >
      <button
        type="button"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={!canGoPrev}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-stone-200 px-4 py-2 text-sm font-semibold text-stone-700 transition hover:border-[#e23d28] hover:text-[#e23d28] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <FiChevronLeft aria-hidden="true" />
        Previous
      </button>

      <p className="text-sm font-medium text-stone-600" aria-live="polite">
        Page <span className="font-bold text-stone-900">{currentPage}</span> of{" "}
        <span className="font-bold text-stone-900">{totalPages}</span>
      </p>

      <button
        type="button"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={!canGoNext}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-stone-200 px-4 py-2 text-sm font-semibold text-stone-700 transition hover:border-[#e23d28] hover:text-[#e23d28] disabled:cursor-not-allowed disabled:opacity-40"
      >
        Next
        <FiChevronRight aria-hidden="true" />
      </button>
    </nav>
  );
}

export default Pagination;
