import { FiSearch, FiX } from "react-icons/fi";

function SearchBar({
  value,
  onChange,
  placeholder = "Search restaurants or cuisines",
  ariaLabel = "Search restaurants or cuisines",
  hint = "Try “pizza”",
}) {
  return (
    <label className="flex w-full items-center gap-3 rounded-2xl border border-orange-100 bg-white px-4 py-3 shadow-lg shadow-orange-900/5 transition focus-within:border-[#e23d28] focus-within:ring-4 focus-within:ring-orange-100 sm:px-5 sm:py-3.5">
      <FiSearch className="shrink-0 text-xl text-[#e23d28]" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="min-w-0 flex-1 bg-transparent text-sm text-stone-800 outline-none placeholder:text-stone-400 sm:text-base"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-stone-500 transition hover:bg-orange-50 hover:text-[#e23d28]"
        >
          <FiX size={16} />
        </button>
      ) : hint ? (
        <span className="hidden border-l border-stone-200 pl-4 text-sm text-stone-400 md:block">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

export default SearchBar;
