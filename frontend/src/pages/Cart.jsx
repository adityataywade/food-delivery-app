import { useDispatch, useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  FiArrowLeft,
  FiClock,
  FiMapPin,
  FiMinus,
  FiPlus,
  FiShoppingBag,
  FiTrash2,
} from "react-icons/fi";
import ImageWithFallback from "../components/ImageWithFallback";
import Navbar from "../components/Navbar";
import {
  clearCartAll,
  clearCartError,
  fetchCart,
  removeCartItemById,
  selectCartCount,
  selectCartSubtotal,
  updateCartItemQuantity,
} from "../redux/cartSlice";

function CartSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading cart">
      <div className="animate-pulse rounded-2xl border border-orange-100 bg-white p-6">
        <div className="h-6 w-1/3 rounded bg-stone-200" />
        <div className="mt-3 h-4 w-1/2 rounded bg-stone-100" />
      </div>
      {Array.from({ length: 2 }).map((_, index) => (
        <div
          key={index}
          className="animate-pulse flex items-center gap-4 rounded-2xl border border-orange-100 bg-white p-4"
        >
          <div className="h-20 w-24 rounded-xl bg-orange-100/70" />
          <div className="flex-1 space-y-2">
            <div className="h-5 w-1/2 rounded bg-stone-200" />
            <div className="h-4 w-1/4 rounded bg-stone-100" />
          </div>
          <div className="h-9 w-24 rounded-lg bg-stone-200" />
        </div>
      ))}
    </div>
  );
}

function Cart() {
  const dispatch = useDispatch();
  const {
    items = [],
    restaurant = null,
    loading = false,
    clearing = false,
    pendingFoodIds = [],
    error = null,
  } = useSelector((state) => state.cart);
  const userData = useSelector((state) => state.user.userData);
  const cartCount = useSelector(selectCartCount);
  const subtotal = useSelector(selectCartSubtotal);

  const activeRestaurantId = restaurant?._id || items[0]?.restaurantId;
  const activeRestaurantName =
    restaurant?.name || items[0]?.restaurantName || "Restaurant";

  return (
    <div className="min-h-screen bg-[#fffaf7] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-[#e23d28] transition hover:bg-orange-50"
          >
            <FiArrowLeft aria-hidden="true" />
            Continue shopping
          </Link>

          {userData && (
            <Link
              to="/addresses"
              className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-white px-4 py-2 text-sm font-semibold text-stone-700 transition hover:border-[#e23d28] hover:text-[#e23d28]"
            >
              <FiMapPin className="text-[#e23d28]" />
              Saved delivery addresses
            </Link>
          )}
        </div>

        <h1 className="mb-6 text-2xl font-black tracking-tight text-stone-900 sm:text-3xl">
          Your Cart
        </h1>

        {error && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <span>{error}</span>
            <div className="flex items-center gap-3">
              {userData && (
                <button
                  type="button"
                  onClick={() => dispatch(fetchCart())}
                  className="cursor-pointer font-semibold underline"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={() => dispatch(clearCartError())}
                className="cursor-pointer font-semibold"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <CartSkeleton />
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-orange-200 bg-white px-6 py-16 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#fff4ee] text-[#e23d28]">
              <FiShoppingBag size={28} />
            </span>
            <h2 className="mt-4 text-xl font-bold text-stone-900">
              Your cart is empty
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-stone-500">
              Explore restaurants nearby and add delicious dishes to get started.
            </p>
            <Link
              to="/"
              className="mt-6 inline-block rounded-full bg-[#e23d28] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c83120]"
            >
              Browse restaurants
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <div className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#e23d28]">
                      Ordering from
                    </p>
                    <h2 className="mt-1 text-xl font-bold text-stone-900">
                      {activeRestaurantId ? (
                        <Link
                          to={`/restaurant/${activeRestaurantId}`}
                          className="hover:text-[#e23d28] hover:underline"
                        >
                          {activeRestaurantName}
                        </Link>
                      ) : (
                        activeRestaurantName
                      )}
                    </h2>
                    {restaurant?.address && (
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-stone-500">
                        <FiMapPin className="shrink-0 text-[#e23d28]" />
                        {restaurant.address}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {Number.isFinite(Number(restaurant?.deliveryTime)) && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-stone-700">
                        <FiClock className="text-[#e23d28]" />
                        {restaurant.deliveryTime} min
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={clearing}
                      onClick={() => dispatch(clearCartAll())}
                      className="cursor-pointer text-xs font-semibold text-rose-700 hover:underline disabled:opacity-50"
                    >
                      {clearing ? "Clearing..." : "Clear cart"}
                    </button>
                  </div>
                </div>
              </div>

              <ul className="space-y-3">
                {items.map((item) => {
                  const isBusy = pendingFoodIds.includes(item.foodId);
                  const unitPrice = Number(item.price) || 0;
                  const lineTotal = unitPrice * item.quantity;

                  return (
                    <li
                      key={item.foodId}
                      className="flex flex-col gap-4 rounded-2xl border border-orange-100 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
                    >
                      <ImageWithFallback
                        src={item.image}
                        alt={item.name}
                        className="h-24 w-full rounded-xl object-cover sm:h-20 sm:w-24"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
                              item.isVeg ? "bg-emerald-600" : "bg-rose-600"
                            }`}
                            title={item.isVeg ? "Vegetarian" : "Non-Vegetarian"}
                          />
                          <h3 className="truncate text-base font-bold text-stone-900">
                            {item.name}
                          </h3>
                        </div>
                        <p className="mt-1 text-sm text-stone-500">
                          ₹{unitPrice.toLocaleString("en-IN")} each
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-4 sm:justify-end">
                        <div className="inline-flex items-center gap-2 rounded-lg border border-[#e23d28] bg-[#fff4ee] px-2 py-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`Decrease ${item.name} quantity`}
                            onClick={() =>
                              dispatch(
                                updateCartItemQuantity({
                                  foodId: item.foodId,
                                  quantity: item.quantity - 1,
                                })
                              )
                            }
                            className="cursor-pointer rounded p-1 text-[#e23d28] hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <FiMinus size={14} />
                          </button>
                          <span className="min-w-5 text-center text-sm font-bold text-stone-900">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={isBusy || item.quantity >= 99}
                            aria-label={`Increase ${item.name} quantity`}
                            onClick={() =>
                              dispatch(
                                updateCartItemQuantity({
                                  foodId: item.foodId,
                                  quantity: item.quantity + 1,
                                })
                              )
                            }
                            className="cursor-pointer rounded p-1 text-[#e23d28] hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <FiPlus size={14} />
                          </button>
                        </div>

                        <p className="min-w-16 text-right font-bold text-stone-900">
                          ₹{lineTotal.toLocaleString("en-IN")}
                        </p>

                        <button
                          type="button"
                          disabled={isBusy}
                          aria-label={`Remove ${item.name}`}
                          onClick={() => dispatch(removeCartItemById(item.foodId))}
                          className="cursor-pointer rounded-full p-2 text-stone-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <FiTrash2 size={16} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <aside className="h-fit rounded-2xl border border-orange-100 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-stone-900">Bill Summary</h2>
              <dl className="mt-4 space-y-3 border-b border-orange-100 pb-4 text-sm">
                <div className="flex items-center justify-between text-stone-600">
                  <dt>Total items</dt>
                  <dd className="font-semibold text-stone-900">{cartCount}</dd>
                </div>
                <div className="flex items-center justify-between text-base font-bold text-stone-900">
                  <dt>Item Subtotal</dt>
                  <dd>₹{subtotal.toLocaleString("en-IN")}</dd>
                </div>
              </dl>

              {userData ? (
                <Link
                  to="/checkout"
                  className="mt-5 block w-full rounded-full bg-[#e23d28] px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-[#c83120]"
                >
                  Proceed to Checkout
                </Link>
              ) : (
                <>
                  <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900">
                    You are browsing as a guest.{" "}
                    <Link to="/signin" className="font-bold underline">
                      Sign in
                    </Link>{" "}
                    to save your cart and proceed to checkout.
                  </p>
                  <Link
                    to="/signin"
                    className="mt-4 block w-full rounded-full bg-[#e23d28] px-4 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-[#c83120]"
                  >
                    Sign in to Checkout
                  </Link>
                </>
              )}

              {activeRestaurantId && (
                <Link
                  to={`/restaurant/${activeRestaurantId}`}
                  className="mt-3 block w-full rounded-full border border-[#e23d28] px-4 py-2.5 text-center text-sm font-semibold text-[#e23d28] transition hover:bg-[#fff4ee]"
                >
                  Add more items
                </Link>
              )}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}

export default Cart;
