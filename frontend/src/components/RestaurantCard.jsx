import { FiClock, FiStar } from "react-icons/fi";
import { Link } from "react-router-dom";
import ImageWithFallback from "./ImageWithFallback";

function RestaurantCard({ restaurant }) {
  const restaurantId = restaurant._id || restaurant.id;
  const cuisineLabel = Array.isArray(restaurant.cuisine)
    ? restaurant.cuisine.join(", ")
    : restaurant.cuisine || "Cuisine unavailable";

  const ratingNum = Number(restaurant.rating);
  const hasRating = Number.isFinite(ratingNum) && ratingNum > 0;

  const priceForTwo = Number(restaurant.priceForTwo);
  const priceLabel =
    Number.isFinite(priceForTwo) && priceForTwo > 0
      ? `₹${priceForTwo.toLocaleString("en-IN")} for two`
      : "Price unavailable";

  const deliveryTime = Number(restaurant.deliveryTime);
  const deliveryLabel =
    Number.isFinite(deliveryTime) && deliveryTime > 0
      ? `${deliveryTime} min`
      : "Time unavailable";

  const isOpen = restaurant.isOpen !== false;

  return (
    <Link
      to={`/restaurant/${restaurantId}`}
      aria-label={`View ${restaurant.name} details`}
      className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e23d28]"
    >
      <article
        className={`group overflow-hidden rounded-2xl border border-orange-100/70 bg-white p-2 transition duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-stone-900/10 ${
          !isOpen ? "opacity-85" : ""
        }`}
      >
        <div className="relative overflow-hidden rounded-xl">
          <ImageWithFallback
            src={restaurant.image}
            alt={`${restaurant.name} restaurant`}
            className={`h-48 w-full object-cover transition duration-300 group-hover:scale-105 sm:h-52 ${
              !isOpen ? "grayscale-[35%]" : ""
            }`}
          />
          <span
            className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-xs font-bold shadow ${
              isOpen
                ? "bg-emerald-700 text-white"
                : "bg-stone-800/90 text-stone-100"
            }`}
          >
            {isOpen ? "Open" : "Closed"}
          </span>
          <span className="absolute right-3 top-3 rounded-md bg-white/95 px-2 py-1 text-xs font-semibold text-stone-700 shadow-sm">
            {priceLabel}
          </span>
        </div>

        <div className="px-2 pb-2 pt-3">
          <div className="flex items-start justify-between gap-3">
            <h3 className="line-clamp-1 text-base font-bold text-stone-900 sm:text-lg">
              {restaurant.name}
            </h3>
            <span className="flex shrink-0 items-center gap-1 rounded-md bg-emerald-700 px-1.5 py-1 text-xs font-bold text-white">
              {hasRating ? ratingNum.toFixed(1) : "New"}
              <FiStar className="fill-current" size={11} />
            </span>
          </div>
          <p className="mt-1 line-clamp-1 text-sm text-stone-500">
            {cuisineLabel}
          </p>
          <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-3 text-xs text-stone-500 sm:text-sm">
            <span className="truncate">{restaurant.address || "Address unavailable"}</span>
            <span className="flex shrink-0 items-center gap-1 font-medium text-stone-700">
              <FiClock className="text-[#e23d28]" />
              {deliveryLabel}
            </span>
          </div>
        </div>
      </article>
    </Link>
  );
}

export default RestaurantCard;
