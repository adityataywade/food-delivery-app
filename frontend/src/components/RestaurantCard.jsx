import { FiClock, FiStar } from 'react-icons/fi'
import { Link } from 'react-router-dom'

function RestaurantCard({ restaurant }) {
  const priceForTwo = Number(restaurant.priceForTwo)
  const priceLabel = Number.isFinite(priceForTwo)
    ? `₹${priceForTwo.toLocaleString('en-IN')} for two`
    : 'Price unavailable'

  return (
    <Link
      to={`/restaurant/${restaurant.id}`}
      aria-label={`View ${restaurant.name} details`}
      className='block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e23d28]'
    >
      <article className='group overflow-hidden rounded-2xl bg-white p-2 transition duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-stone-900/10'>
        <div className='relative overflow-hidden rounded-xl'>
          <img
            src={restaurant.image}
            alt={`${restaurant.name} food`}
            loading='lazy'
            className='h-48 w-full object-cover transition duration-300 group-hover:scale-105 sm:h-52'
          />
          {restaurant.offer && (
            <span className='absolute bottom-3 left-3 rounded-md bg-[#2563a6] px-2.5 py-1 text-xs font-bold text-white shadow'>
              {restaurant.offer}
            </span>
          )}
          <span className='absolute right-3 top-3 rounded-md bg-white/95 px-2 py-1 text-xs font-semibold text-stone-700'>
            {priceLabel}
          </span>
        </div>

        <div className='px-2 pb-2 pt-3'>
          <div className='flex items-start justify-between gap-3'>
            <h3 className='line-clamp-1 text-base font-bold text-stone-900 sm:text-lg'>
              {restaurant.name}
            </h3>
            <span className='flex shrink-0 items-center gap-1 rounded-md bg-emerald-700 px-1.5 py-1 text-xs font-bold text-white'>
              {restaurant.rating.toFixed(1)}
              <FiStar className='fill-current' size={11} />
            </span>
          </div>
          <p className='mt-1 line-clamp-1 text-sm text-stone-500'>{restaurant.cuisine}</p>
          <div className='mt-3 flex items-center justify-between border-t border-stone-100 pt-3 text-xs text-stone-500 sm:text-sm'>
            <span>{restaurant.area}</span>
            <span className='flex items-center gap-1 font-medium text-stone-700'>
              <FiClock className='text-[#e23d28]' />
              {restaurant.deliveryTime} min
            </span>
          </div>
        </div>
      </article>
    </Link>
  )
}

export default RestaurantCard
