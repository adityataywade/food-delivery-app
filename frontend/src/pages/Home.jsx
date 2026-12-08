import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { FiArrowDown, FiCheck, FiSliders, FiStar } from "react-icons/fi";
import { fetchRestaurants } from "../api/restaurantApi";
import CategoryList from "../components/CategoryList";
import Navbar from "../components/Navbar";
import Pagination from "../components/Pagination";
import RestaurantCard from "../components/RestaurantCard";
import SearchBar from "../components/SearchBar";

const PAGE_SIZE = 8;

const DEFAULT_FILTERS = {
  q: "",
  cuisine: "all",
  minRating: "",
  openOnly: false,
  sort: "recommended",
  page: 1,
};

function RestaurantSkeletonGrid() {
  return (
    <div
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4"
      role="status"
      aria-label="Loading restaurants"
    >
      {Array.from({ length: 4 }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse overflow-hidden rounded-2xl border border-orange-100 bg-white p-2"
        >
          <div className="h-48 rounded-xl bg-orange-100/70 sm:h-52" />
          <div className="space-y-3 px-2 pb-2 pt-4">
            <div className="flex justify-between gap-3">
              <div className="h-5 w-2/3 rounded bg-stone-200" />
              <div className="h-5 w-12 rounded bg-stone-200" />
            </div>
            <div className="h-4 w-1/2 rounded bg-stone-100" />
            <div className="flex justify-between border-t border-stone-100 pt-3">
              <div className="h-4 w-24 rounded bg-stone-100" />
              <div className="h-4 w-16 rounded bg-stone-100" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function Home() {
  const [restaurants, setRestaurants] = useState([]);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    limit: PAGE_SIZE,
    totalRestaurants: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const [searchInput, setSearchInput] = useState("");
  const [queryFilters, setQueryFilters] = useState(DEFAULT_FILTERS);
  const requestIdRef = useRef(0);

  // Debounce search input and reset pagination to page 1 in a single update
  useEffect(() => {
    const trimmed = searchInput.trim();
    const timer = setTimeout(() => {
      setQueryFilters((prev) => {
        if (prev.q === trimmed) return prev;
        return { ...prev, q: trimmed, page: 1 };
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++requestIdRef.current;

    const loadRestaurants = async () => {
      setIsLoading(true);
      setErrorMessage("");

      try {
        const result = await fetchRestaurants(
          {
            q: queryFilters.q,
            cuisine: queryFilters.cuisine,
            minRating: queryFilters.minRating,
            isOpen: queryFilters.openOnly ? true : undefined,
            sort: queryFilters.sort,
            page: queryFilters.page,
            limit: PAGE_SIZE,
          },
          { signal: controller.signal }
        );

        if (controller.signal.aborted || requestId !== requestIdRef.current) {
          return;
        }

        setRestaurants(result.restaurants);
        setPagination(result.pagination);
      } catch (error) {
        if (controller.signal.aborted || requestId !== requestIdRef.current) {
          return;
        }

        setErrorMessage(
          error.response?.data?.message ||
            (isAxiosError(error)
              ? "Unable to load restaurants. Check your connection and try again."
              : error.message || "Unable to load restaurants. Please try again.")
        );
      } finally {
        if (!controller.signal.aborted && requestId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    };

    loadRestaurants();

    return () => controller.abort();
  }, [queryFilters, retryCount]);

  const handleCuisineSelect = (cuisine) => {
    setQueryFilters((prev) => ({
      ...prev,
      cuisine,
      page: 1,
    }));
  };

  const handleMinRatingToggle = (ratingValue) => {
    setQueryFilters((prev) => ({
      ...prev,
      minRating: prev.minRating === ratingValue ? "" : ratingValue,
      page: 1,
    }));
  };

  const handleOpenOnlyToggle = () => {
    setQueryFilters((prev) => ({
      ...prev,
      openOnly: !prev.openOnly,
      page: 1,
    }));
  };

  const handleSortChange = (sortValue) => {
    setQueryFilters((prev) => ({
      ...prev,
      sort: sortValue,
      page: 1,
    }));
  };

  const handlePageChange = (nextPage) => {
    setQueryFilters((prev) => ({
      ...prev,
      page: nextPage,
    }));
  };

  const handleClearAll = () => {
    setSearchInput("");
    setQueryFilters(DEFAULT_FILTERS);
  };

  const hasActiveFilters =
    Boolean(searchInput.trim()) ||
    Boolean(queryFilters.q) ||
    queryFilters.cuisine !== "all" ||
    Boolean(queryFilters.minRating) ||
    queryFilters.openOnly ||
    queryFilters.sort !== "recommended";

  return (
    <div className="min-h-screen bg-[#fffaf7] text-stone-900">
      <Navbar />

      <main>
        <section className="relative overflow-hidden bg-gradient-to-br from-[#fff0e8] via-[#fff8f1] to-[#ffe1cf]">
          <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-white/50 blur-3xl" />
          <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
            <p className="mb-3 text-sm font-bold uppercase tracking-[0.2em] text-[#e23d28]">
              Freshly prepared · Delivered fast
            </p>
            <h1 className="max-w-3xl text-4xl font-black leading-tight tracking-tight text-stone-900 sm:text-5xl lg:text-6xl">
              Discover great food from local kitchens near you.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-7 text-stone-600 sm:text-lg">
              Search by restaurant or cuisine, filter by ratings and open hours,
              and order straight to your door.
            </p>
            <div className="mt-8 max-w-3xl">
              <SearchBar
                value={searchInput}
                onChange={setSearchInput}
                placeholder="Search restaurants or cuisines (e.g. Pizza, Indian, Chinese)"
                ariaLabel="Search restaurants or cuisines"
                hint="Try “pizza”"
              />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-stone-600">
              <span>Popular cuisines:</span>
              {["North Indian", "Chinese", "Pizza"].map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setSearchInput(item)}
                  className="cursor-pointer rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-stone-700 transition hover:bg-white hover:text-[#e23d28]"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-9 sm:px-6 sm:py-12 lg:px-8">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#e23d28]">
                A little something for everyone
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
                Explore by cuisine
              </h2>
            </div>
            {queryFilters.cuisine !== "all" && (
              <button
                type="button"
                onClick={() => handleCuisineSelect("all")}
                className="shrink-0 cursor-pointer text-sm font-semibold text-[#e23d28] hover:underline"
              >
                Clear cuisine
              </button>
            )}
          </div>
          <CategoryList
            activeCategory={queryFilters.cuisine}
            onSelect={handleCuisineSelect}
          />
        </section>

        <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-col gap-4 border-t border-orange-100 pt-8 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold text-[#e23d28]">Picked for you</p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
                Restaurants near you
              </h2>
              <p className="mt-1 text-sm text-stone-500" aria-live="polite">
                {isLoading
                  ? "Loading restaurants..."
                  : errorMessage
                    ? "Restaurant results are unavailable"
                    : `${pagination.totalRestaurants} ${
                        pagination.totalRestaurants === 1 ? "place" : "places"
                      } found`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={queryFilters.openOnly}
                onClick={handleOpenOnlyToggle}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition ${
                  queryFilters.openOnly
                    ? "border-[#e23d28] bg-[#fff0e8] text-[#c83120]"
                    : "border-stone-200 bg-white text-stone-700 hover:border-orange-200"
                }`}
              >
                {queryFilters.openOnly && <FiCheck size={14} />}
                Open Now
              </button>

              <button
                type="button"
                aria-pressed={queryFilters.minRating === "4"}
                onClick={() => handleMinRatingToggle("4")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition ${
                  queryFilters.minRating === "4"
                    ? "border-[#e23d28] bg-[#fff0e8] text-[#c83120]"
                    : "border-stone-200 bg-white text-stone-700 hover:border-orange-200"
                }`}
              >
                <FiStar size={14} />
                Rating 4.0+
              </button>

              <button
                type="button"
                aria-pressed={queryFilters.minRating === "4.5"}
                onClick={() => handleMinRatingToggle("4.5")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition ${
                  queryFilters.minRating === "4.5"
                    ? "border-[#e23d28] bg-[#fff0e8] text-[#c83120]"
                    : "border-stone-200 bg-white text-stone-700 hover:border-orange-200"
                }`}
              >
                <FiSliders size={14} />
                Rating 4.5+
              </button>

              <label className="flex items-center gap-2 rounded-full border border-stone-200 bg-white px-4 py-2 text-sm text-stone-700">
                <FiArrowDown className="text-[#e23d28]" aria-hidden="true" />
                <span className="sr-only">Sort restaurants by</span>
                <select
                  value={queryFilters.sort}
                  onChange={(event) => handleSortChange(event.target.value)}
                  className="cursor-pointer bg-transparent font-medium outline-none"
                  aria-label="Sort restaurants"
                >
                  <option value="recommended">Recommended</option>
                  <option value="rating_desc">Rating: High to Low</option>
                  <option value="deliveryTime_asc">Fastest Delivery</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                </select>
              </label>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="cursor-pointer rounded-full px-3 py-2 text-sm font-semibold text-[#e23d28] hover:underline"
                >
                  Reset all
                </button>
              )}
            </div>
          </div>

          {isLoading ? (
            <RestaurantSkeletonGrid />
          ) : errorMessage ? (
            <div
              className="rounded-2xl border border-red-100 bg-white px-6 py-12 text-center"
              role="alert"
            >
              <h3 className="text-xl font-bold text-stone-800">
                Restaurants couldn&apos;t load
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-500">
                {errorMessage}
              </p>
              <button
                type="button"
                onClick={() => setRetryCount((count) => count + 1)}
                className="mt-5 cursor-pointer rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c83120]"
              >
                Try again
              </button>
            </div>
          ) : restaurants.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-orange-200 bg-white px-6 py-14 text-center">
              <span className="text-4xl" role="img" aria-label="Empty plate">
                🍽️
              </span>
              <h3 className="mt-4 text-xl font-bold text-stone-800">
                {hasActiveFilters
                  ? "No restaurants match your filters"
                  : "No restaurants available yet"}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-500">
                {hasActiveFilters
                  ? "Try a different search keyword, cuisine, or clear your filters to browse all available kitchens."
                  : "Check back soon to discover restaurants near you."}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="mt-5 cursor-pointer rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c83120]"
                >
                  Clear search and filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
                {restaurants.map((restaurant) => (
                  <RestaurantCard
                    key={restaurant._id || restaurant.id}
                    restaurant={restaurant}
                  />
                ))}
              </div>

              <Pagination
                currentPage={pagination.currentPage}
                totalPages={pagination.totalPages}
                onPageChange={handlePageChange}
                disabled={isLoading}
                label="Restaurant pagination"
              />
            </>
          )}
        </section>
      </main>
    </div>
  );
}

export default Home;
