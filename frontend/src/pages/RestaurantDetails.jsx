import { useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import {
  FiArrowDown,
  FiArrowLeft,
  FiClock,
  FiMapPin,
  FiMinus,
  FiPlus,
  FiShoppingBag,
  FiStar,
} from "react-icons/fi";
import { Link, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { fetchFoodsByRestaurant } from "../api/foodApi";
import { fetchRestaurantById } from "../api/restaurantApi";
import ConfirmDialog from "../components/ConfirmDialog";
import ImageWithFallback from "../components/ImageWithFallback";
import Navbar from "../components/Navbar";
import Pagination from "../components/Pagination";
import SearchBar from "../components/SearchBar";
import RestaurantReviewsSection from "../components/reviews/RestaurantReviewsSection";
import {
  addItemToCart,
  clearCartConflict,
  clearCartError,
  selectCartCount,
  selectCartSubtotal,
  updateCartItemQuantity,
} from "../redux/cartSlice";

const MENU_PAGE_SIZE = 12;

const DEFAULT_MENU_FILTERS = {
  q: "",
  category: "all",
  isVeg: "all",
  sort: "recommended",
  page: 1,
};

function MenuSkeletonGrid() {
  return (
    <div
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      role="status"
      aria-label="Loading menu"
    >
      {Array.from({ length: 3 }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse overflow-hidden rounded-2xl border border-orange-100 bg-white"
        >
          <div className="h-44 bg-orange-100/70 sm:h-48" />
          <div className="space-y-3 p-4">
            <div className="h-5 w-2/3 rounded bg-stone-200" />
            <div className="h-4 w-full rounded bg-stone-100" />
            <div className="flex justify-between border-t border-stone-100 pt-3">
              <div className="h-5 w-20 rounded bg-stone-200" />
              <div className="h-9 w-24 rounded-lg bg-stone-200" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function RestaurantDetails() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const {
    items: cartItems = [],
    pendingFoodIds = [],
    error: cartError = null,
    conflict: cartConflict = null,
  } = useSelector((state) => state.cart);
  const cartCount = useSelector(selectCartCount);
  const cartSubtotal = useSelector(selectCartSubtotal);

  const [restaurant, setRestaurant] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const [foods, setFoods] = useState([]);
  const [categories, setCategories] = useState([]);
  const [foodsPagination, setFoodsPagination] = useState({
    currentPage: 1,
    limit: MENU_PAGE_SIZE,
    totalFoods: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [foodsLoading, setFoodsLoading] = useState(true);
  const [foodsError, setFoodsError] = useState("");
  const [foodsRetryCount, setFoodsRetryCount] = useState(0);

  const [foodSearchInput, setFoodSearchInput] = useState("");
  const [menuFilters, setMenuFilters] = useState(DEFAULT_MENU_FILTERS);
  const menuRequestIdRef = useRef(0);

  useEffect(() => {
    const trimmed = foodSearchInput.trim();
    const timer = setTimeout(() => {
      setMenuFilters((prev) => {
        if (prev.q === trimmed) return prev;
        return { ...prev, q: trimmed, page: 1 };
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [foodSearchInput]);

  useEffect(() => {
    const controller = new AbortController();

    const loadRestaurant = async () => {
      setIsLoading(true);
      setErrorMessage("");
      setNotFound(false);

      try {
        const fetched = await fetchRestaurantById(id, {
          signal: controller.signal,
        });

        if (!fetched) {
          setNotFound(true);
          return;
        }

        setRestaurant(fetched);
      } catch (error) {
        if (controller.signal.aborted) return;

        if (isAxiosError(error) && error.response?.status === 404) {
          setNotFound(true);
        } else {
          setErrorMessage(
            error.response?.data?.message ||
              (isAxiosError(error)
                ? "Unable to load this restaurant. Check your connection and try again."
                : error.message ||
                  "Unable to load this restaurant. Please try again.")
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    loadRestaurant();

    return () => controller.abort();
  }, [id, retryCount]);

  useEffect(() => {
    const controller = new AbortController();
    const requestId = ++menuRequestIdRef.current;

    const loadFoods = async () => {
      setFoodsLoading(true);
      setFoodsError("");

      try {
        const isVegParam =
          menuFilters.isVeg === "veg"
            ? true
            : menuFilters.isVeg === "non-veg"
              ? false
              : undefined;

        const result = await fetchFoodsByRestaurant(
          id,
          {
            q: menuFilters.q,
            category: menuFilters.category,
            isVeg: isVegParam,
            sort: menuFilters.sort,
            page: menuFilters.page,
            limit: MENU_PAGE_SIZE,
          },
          { signal: controller.signal }
        );

        if (controller.signal.aborted || requestId !== menuRequestIdRef.current) {
          return;
        }

        setFoods(result.foods);
        setCategories(result.categories);
        setFoodsPagination(result.pagination);
      } catch (error) {
        if (controller.signal.aborted || requestId !== menuRequestIdRef.current) {
          return;
        }

        setFoodsError(
          error.response?.data?.message ||
            (isAxiosError(error)
              ? "Unable to load this menu. Check your connection and try again."
              : error.message || "Unable to load this menu. Please try again.")
        );
      } finally {
        if (!controller.signal.aborted && requestId === menuRequestIdRef.current) {
          setFoodsLoading(false);
        }
      }
    };

    loadFoods();

    return () => controller.abort();
  }, [id, menuFilters, foodsRetryCount]);

  const cuisine = Array.isArray(restaurant?.cuisine)
    ? restaurant.cuisine.join(", ")
    : restaurant?.cuisine || "Cuisine unavailable";
  const rating = Number(restaurant?.rating);
  const hasRating = Number.isFinite(rating) && rating > 0;
  const deliveryTime = Number(restaurant?.deliveryTime);
  const deliveryLabel =
    Number.isFinite(deliveryTime) && deliveryTime > 0
      ? `${deliveryTime} min`
      : "Time unavailable";
  const isRestaurantOpen = restaurant?.isOpen !== false;

  const hasActiveMenuFilters =
    Boolean(foodSearchInput.trim()) ||
    Boolean(menuFilters.q) ||
    menuFilters.category !== "all" ||
    menuFilters.isVeg !== "all" ||
    menuFilters.sort !== "recommended";

  const handleClearMenuFilters = () => {
    setFoodSearchInput("");
    setMenuFilters(DEFAULT_MENU_FILTERS);
  };

  return (
    <div className="min-h-screen bg-[#fffaf7] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-[#e23d28] transition hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e23d28]"
        >
          <FiArrowLeft aria-hidden="true" />
          Back to restaurants
        </Link>

        {isLoading ? (
          <div
            className="rounded-2xl border border-orange-100 bg-white px-6 py-16 text-center"
            role="status"
          >
            <span className="mx-auto block h-8 w-8 animate-spin rounded-full border-4 border-orange-100 border-t-[#e23d28]" />
            <p className="mt-4 text-sm font-medium text-stone-600">
              Loading restaurant...
            </p>
          </div>
        ) : notFound ? (
          <div className="rounded-2xl border border-dashed border-orange-200 bg-white px-6 py-16 text-center">
            <h1 className="text-2xl font-bold text-stone-900">
              Restaurant not found
            </h1>
            <p className="mt-2 text-sm text-stone-500">
              This restaurant may have been removed or the link may be incorrect.
            </p>
          </div>
        ) : errorMessage ? (
          <div
            className="rounded-2xl border border-red-100 bg-white px-6 py-14 text-center"
            role="alert"
          >
            <h1 className="text-2xl font-bold text-stone-900">
              Restaurant details couldn&apos;t load
            </h1>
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
        ) : restaurant ? (
          <>
            <article className="overflow-hidden rounded-3xl border border-orange-100 bg-white shadow-sm">
              <div className="grid md:grid-cols-2">
                <ImageWithFallback
                  src={restaurant.image}
                  alt={`${restaurant.name} restaurant`}
                  loading="eager"
                  className="h-64 w-full object-cover sm:h-80 md:h-full md:min-h-[400px]"
                />
                <div className="flex flex-col justify-center p-6 sm:p-9 lg:p-12">
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#e23d28]">
                      Restaurant details
                    </p>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        isRestaurantOpen
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-stone-200 text-stone-700"
                      }`}
                    >
                      {isRestaurantOpen ? "Open now" : "Closed"}
                    </span>
                  </div>

                  <h1 className="mt-3 text-3xl font-black tracking-tight text-stone-900 sm:text-4xl">
                    {restaurant.name}
                  </h1>

                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white">
                      {hasRating ? rating.toFixed(1) : "New"}
                      <FiStar className="fill-current" size={14} />
                    </span>
                    {Number(restaurant.reviewCount) > 0 && (
                      <a
                        href="#reviews-heading"
                        className="text-sm font-semibold text-stone-700 underline-offset-4 hover:text-[#e23d28] hover:underline"
                      >
                        ({restaurant.reviewCount}{" "}
                        {restaurant.reviewCount === 1 ? "review" : "reviews"})
                      </a>
                    )}
                    <span className="text-sm text-stone-500">{cuisine}</span>
                  </div>

                  {restaurant.description && (
                    <p className="mt-5 text-base leading-7 text-stone-600">
                      {restaurant.description}
                    </p>
                  )}

                  {!isRestaurantOpen && (
                    <p
                      role="status"
                      className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900"
                    >
                      This restaurant is currently closed. Ordering is temporarily
                      unavailable.
                    </p>
                  )}

                  <dl className="mt-7 divide-y divide-orange-100 border-y border-orange-100">
                    <div className="flex items-start gap-3 py-4">
                      <FiMapPin className="mt-0.5 shrink-0 text-lg text-[#e23d28]" />
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-stone-400">
                          Address
                        </dt>
                        <dd className="mt-1 text-sm font-medium text-stone-800">
                          {restaurant.address || "Address unavailable"}
                        </dd>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-4 py-4">
                      <dt className="flex items-center gap-3 text-sm text-stone-500">
                        <FiClock className="text-lg text-[#e23d28]" />
                        Delivery time
                      </dt>
                      <dd className="text-sm font-semibold text-stone-800">
                        {deliveryLabel}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            </article>

            <section className="mt-8 sm:mt-10" aria-labelledby="menu-heading">
              <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-[#e23d28]">
                    Fresh from the kitchen
                  </p>
                  <h2
                    id="menu-heading"
                    className="mt-1 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl"
                  >
                    Menu
                  </h2>
                  <p className="mt-1 text-sm text-stone-500" aria-live="polite">
                    {foodsLoading
                      ? "Loading menu items..."
                      : foodsError
                        ? "Menu unavailable"
                        : `${foodsPagination.totalFoods} ${
                            foodsPagination.totalFoods === 1 ? "dish" : "dishes"
                          } available`}
                  </p>
                </div>

                <div className="w-full sm:max-w-sm">
                  <SearchBar
                    value={foodSearchInput}
                    onChange={setFoodSearchInput}
                    placeholder="Search dishes in menu"
                    ariaLabel="Search dishes in menu"
                    hint=""
                  />
                </div>
              </div>

              <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-orange-100 bg-white p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { id: "all", label: "All" },
                    { id: "veg", label: "Veg" },
                    { id: "non-veg", label: "Non-Veg" },
                  ].map((diet) => {
                    const active = menuFilters.isVeg === diet.id;
                    return (
                      <button
                        key={diet.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setMenuFilters((prev) => ({
                            ...prev,
                            isVeg: diet.id,
                            page: 1,
                          }))
                        }
                        className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                          active
                            ? "border-[#e23d28] bg-[#fff0e8] text-[#c83120]"
                            : "border-stone-200 bg-white text-stone-700 hover:border-orange-200"
                        }`}
                      >
                        {diet.label}
                      </button>
                    );
                  })}

                  {categories.length > 0 && (
                    <span className="mx-1 hidden h-5 w-px bg-stone-200 sm:inline-block" />
                  )}

                  {categories.length > 0 && (
                    <button
                      type="button"
                      aria-pressed={menuFilters.category === "all"}
                      onClick={() =>
                        setMenuFilters((prev) => ({
                          ...prev,
                          category: "all",
                          page: 1,
                        }))
                      }
                      className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                        menuFilters.category === "all"
                          ? "border-stone-800 bg-stone-800 text-white"
                          : "border-stone-200 bg-white text-stone-700 hover:border-orange-200"
                      }`}
                    >
                      All Categories
                    </button>
                  )}

                  {categories.map((category) => {
                    const active = menuFilters.category === category;
                    return (
                      <button
                        key={category}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setMenuFilters((prev) => ({
                            ...prev,
                            category: active ? "all" : category,
                            page: 1,
                          }))
                        }
                        className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                          active
                            ? "border-stone-800 bg-stone-800 text-white"
                            : "border-stone-200 bg-white text-stone-700 hover:border-orange-200"
                        }`}
                      >
                        {category}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3.5 py-1.5 text-xs text-stone-700 sm:text-sm">
                    <FiArrowDown className="text-[#e23d28]" aria-hidden="true" />
                    <span className="sr-only">Sort menu items</span>
                    <select
                      value={menuFilters.sort}
                      onChange={(event) =>
                        setMenuFilters((prev) => ({
                          ...prev,
                          sort: event.target.value,
                          page: 1,
                        }))
                      }
                      aria-label="Sort menu items"
                      className="cursor-pointer bg-transparent font-medium outline-none"
                    >
                      <option value="recommended">Recommended</option>
                      <option value="price_asc">Price: Low to High</option>
                      <option value="price_desc">Price: High to Low</option>
                      <option value="name_asc">Name: A to Z</option>
                    </select>
                  </label>

                  {hasActiveMenuFilters && (
                    <button
                      type="button"
                      onClick={handleClearMenuFilters}
                      className="cursor-pointer text-xs font-semibold text-[#e23d28] hover:underline sm:text-sm"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {foodsLoading ? (
                <MenuSkeletonGrid />
              ) : foodsError ? (
                <div
                  className="rounded-2xl border border-red-100 bg-white px-6 py-12 text-center"
                  role="alert"
                >
                  <h3 className="text-lg font-bold text-stone-800">
                    Menu couldn&apos;t load
                  </h3>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-500">
                    {foodsError}
                  </p>
                  <button
                    type="button"
                    onClick={() => setFoodsRetryCount((count) => count + 1)}
                    className="mt-5 cursor-pointer rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c83120]"
                  >
                    Retry menu
                  </button>
                </div>
              ) : foods.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-orange-200 bg-white px-6 py-12 text-center">
                  <h3 className="text-lg font-bold text-stone-800">
                    {hasActiveMenuFilters
                      ? "No dishes match your menu filters"
                      : "No menu items available yet"}
                  </h3>
                  <p className="mt-2 text-sm text-stone-500">
                    {hasActiveMenuFilters
                      ? "Try clearing your dish search or category filters."
                      : "Please check back soon for this restaurant's menu."}
                  </p>
                  {hasActiveMenuFilters && (
                    <button
                      type="button"
                      onClick={handleClearMenuFilters}
                      className="mt-5 cursor-pointer rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c83120]"
                    >
                      Clear menu filters
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {foods.map((food) => {
                      const price = Number(food.price);
                      const priceText = Number.isFinite(price)
                        ? `₹${price.toLocaleString("en-IN")}`
                        : "Price unavailable";
                      const cartItem = cartItems.find(
                        (item) => item.foodId === food._id
                      );
                      const canOrder = food.isAvailable && isRestaurantOpen;
                      const isItemPending = pendingFoodIds.includes(food._id);

                      return (
                        <article
                          key={food._id}
                          className="flex flex-col overflow-hidden rounded-2xl border border-orange-100 bg-white shadow-sm transition hover:shadow-lg"
                        >
                          <ImageWithFallback
                            src={food.image}
                            alt={food.name}
                            className="h-44 w-full object-cover sm:h-48"
                          />
                          <div className="flex flex-1 flex-col justify-between p-4">
                            <div>
                              <div className="flex items-start justify-between gap-3">
                                <h3 className="text-lg font-bold text-stone-900">
                                  {food.name}
                                </h3>
                                <span
                                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                                    food.isVeg
                                      ? "bg-emerald-50 text-emerald-800"
                                      : "bg-rose-50 text-rose-800"
                                  }`}
                                >
                                  <span
                                    className={`h-2 w-2 rounded-full ${
                                      food.isVeg ? "bg-emerald-600" : "bg-rose-600"
                                    }`}
                                  />
                                  {food.isVeg ? "Veg" : "Non-Veg"}
                                </span>
                              </div>
                              {food.description && (
                                <p className="mt-2 text-sm leading-6 text-stone-500">
                                  {food.description}
                                </p>
                              )}
                            </div>

                            <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3">
                              <div>
                                <span className="block text-xs font-medium text-stone-500">
                                  {food.category || "Menu item"}
                                  {!food.isAvailable ? " · Unavailable" : ""}
                                </span>
                                <span className="mt-1 block font-bold text-stone-900">
                                  {priceText}
                                </span>
                              </div>

                              {cartItem ? (
                                <div className="inline-flex items-center gap-2 rounded-lg border border-[#e23d28] bg-[#fff4ee] px-2 py-1">
                                  <button
                                    type="button"
                                    disabled={isItemPending}
                                    aria-label={`Decrease ${food.name} quantity`}
                                    onClick={() =>
                                      dispatch(
                                        updateCartItemQuantity({
                                          foodId: food._id,
                                          quantity: cartItem.quantity - 1,
                                        })
                                      )
                                    }
                                    className="cursor-pointer rounded p-1 text-[#e23d28] hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-40"
                                  >
                                    <FiMinus size={14} />
                                  </button>
                                  <span className="min-w-5 text-center text-sm font-bold text-stone-900">
                                    {cartItem.quantity}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={`Increase ${food.name} quantity`}
                                    disabled={!canOrder || isItemPending}
                                    onClick={() =>
                                      dispatch(
                                        updateCartItemQuantity({
                                          foodId: food._id,
                                          quantity: cartItem.quantity + 1,
                                        })
                                      )
                                    }
                                    className="cursor-pointer rounded p-1 text-[#e23d28] hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-40"
                                  >
                                    <FiPlus size={14} />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    dispatch(
                                      addItemToCart({
                                        food,
                                        restaurant,
                                      })
                                    )
                                  }
                                  disabled={!canOrder || isItemPending}
                                  className="cursor-pointer rounded-lg bg-[#e23d28] px-5 py-2 text-sm font-bold text-white transition hover:bg-[#c83120] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {!isRestaurantOpen
                                    ? "CLOSED"
                                    : !food.isAvailable
                                      ? "UNAVAILABLE"
                                      : isItemPending
                                        ? "ADDING..."
                                        : "ADD"}
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  <Pagination
                    currentPage={foodsPagination.currentPage}
                    totalPages={foodsPagination.totalPages}
                    onPageChange={(nextPage) =>
                      setMenuFilters((prev) => ({ ...prev, page: nextPage }))
                    }
                    disabled={foodsLoading}
                    label="Menu pagination"
                  />
                </>
              )}
            </section>

            {cartError && (
              <div
                role="alert"
                className="mt-6 flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                <span>{cartError}</span>
                <button
                  type="button"
                  onClick={() => dispatch(clearCartError())}
                  className="cursor-pointer font-semibold underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            <RestaurantReviewsSection
              key={id}
              restaurantId={id}
              onSummaryUpdate={(nextSummary) => {
                if (!nextSummary) return;
                setRestaurant((prev) =>
                  prev
                    ? {
                        ...prev,
                        rating: nextSummary.averageRating,
                        reviewCount: nextSummary.reviewCount,
                      }
                    : prev
                );
              }}
            />
          </>
        ) : null}
      </main>

      {cartCount > 0 && (
        <div className="sticky bottom-4 z-20 mx-auto max-w-2xl px-4">
          <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#e23d28] px-5 py-3.5 text-white shadow-xl">
            <div>
              <p className="text-xs font-medium text-orange-100">
                {cartCount} {cartCount === 1 ? "item" : "items"} in cart
              </p>
              <p className="text-base font-bold">
                ₹{cartSubtotal.toLocaleString("en-IN")}
              </p>
            </div>
            <Link
              to="/cart"
              className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold text-[#e23d28] transition hover:bg-orange-50"
            >
              <FiShoppingBag />
              View Cart
            </Link>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cartConflict)}
        title="Replace items in cart?"
        message={
          cartConflict?.message ||
          "Your cart contains items from another restaurant. Do you want to clear your cart and add this item?"
        }
        confirmLabel="Clear cart & add"
        cancelLabel="Keep existing cart"
        loading={
          Boolean(cartConflict?.food?._id) &&
          pendingFoodIds.includes(cartConflict.food._id)
        }
        onConfirm={() => {
          if (!cartConflict) return;
          dispatch(
            addItemToCart({
              food: cartConflict.food,
              restaurant: cartConflict.restaurant,
              quantity: cartConflict.quantity || 1,
              replaceCart: true,
            })
          );
        }}
        onCancel={() => dispatch(clearCartConflict())}
      />
    </div>
  );
}

export default RestaurantDetails;
