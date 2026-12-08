import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import { FiArrowLeft, FiClock, FiMapPin, FiStar } from 'react-icons/fi'
import { Link, useParams } from 'react-router-dom'
import apiClient from '../api/client'
import Navbar from '../components/Navbar'
import { useDispatch, useSelector } from 'react-redux'
import { addToCart } from '../redux/cartSlice'

function RestaurantDetails() {
  const { id } = useParams()
  const dispatch = useDispatch()
  const cartItems = useSelector((state) => state.cart.items)
  const [restaurant, setRestaurant] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [notFound, setNotFound] = useState(false)
  const [retryCount, setRetryCount] = useState(0)
  const [foods, setFoods] = useState([])
  const [foodsLoading, setFoodsLoading] = useState(true)
  const [foodsError, setFoodsError] = useState('')
  const [foodsRetryCount, setFoodsRetryCount] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    const fetchRestaurant = async () => {
      setIsLoading(true)
      setErrorMessage('')
      setNotFound(false)

      try {
        const { data } = await apiClient.get(
          `/api/restaurant/${encodeURIComponent(id)}`,
          {
            signal: controller.signal,
          }
        )

        if (data?.success === false) {
          throw new Error(data.message || 'The restaurant request failed.')
        }

        if (!data?.restaurant) {
          setNotFound(true)
          return
        }

        setRestaurant(data.restaurant)
      } catch (error) {
        if (controller.signal.aborted) return

        if (isAxiosError(error) && error.response?.status === 404) {
          setNotFound(true)
        } else {
          setErrorMessage(
            error.response?.data?.message ||
            (isAxiosError(error)
              ? 'Unable to load this restaurant. Check your connection and try again.'
              : error.message || 'Unable to load this restaurant. Please try again.')
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    fetchRestaurant()

    return () => controller.abort()
  }, [id, retryCount])

  useEffect(() => {
    const controller = new AbortController()

    const fetchFoods = async () => {
      setFoodsLoading(true)
      setFoodsError('')

      try {
        const { data } = await apiClient.get(
          `/api/food/restaurant/${encodeURIComponent(id)}`,
          {
            signal: controller.signal,
          }
        )

        if (data?.success === false) {
          throw new Error(data.message || 'The menu request failed.')
        }

        if (!Array.isArray(data?.foods)) {
          throw new Error('The menu service returned an unexpected response.')
        }

        setFoods(data.foods)
      } catch (error) {
        if (controller.signal.aborted) return

        setFoodsError(
          error.response?.data?.message ||
          (isAxiosError(error)
            ? 'Unable to load this menu. Check your connection and try again.'
            : error.message || 'Unable to load this menu. Please try again.')
        )
      } finally {
        if (!controller.signal.aborted) {
          setFoodsLoading(false)
        }
      }
    }

    fetchFoods()

    return () => controller.abort()
  }, [id, foodsRetryCount])

  const cuisine = Array.isArray(restaurant?.cuisine)
    ? restaurant.cuisine.join(', ')
    : restaurant?.cuisine || 'Cuisine unavailable'
  const rating = Number(restaurant?.rating)
  const priceForTwo = Number(restaurant?.priceForTwo)
  const priceLabel = Number.isFinite(priceForTwo)
    ? `₹${priceForTwo.toLocaleString('en-IN')} for two`
    : 'Price unavailable'

  return (
    <div className='min-h-screen bg-[#fffaf7] text-stone-900'>
      <Navbar />

      <main className='mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8'>
        <Link
          to='/'
          className='mb-6 inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-[#e23d28] transition hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e23d28]'
        >
          <FiArrowLeft aria-hidden='true' />
          Back to restaurants
        </Link>

        {isLoading ? (
          <div className='rounded-2xl border border-orange-100 bg-white px-6 py-16 text-center' role='status'>
            <span className='mx-auto block h-8 w-8 animate-spin rounded-full border-4 border-orange-100 border-t-[#e23d28]' />
            <p className='mt-4 text-sm font-medium text-stone-600'>Loading restaurant...</p>
          </div>
        ) : notFound ? (
          <div className='rounded-2xl border border-dashed border-orange-200 bg-white px-6 py-16 text-center'>
            <h1 className='text-2xl font-bold text-stone-900'>Restaurant not found</h1>
            <p className='mt-2 text-sm text-stone-500'>
              This restaurant may have been removed or the link may be incorrect.
            </p>
          </div>
        ) : errorMessage ? (
          <div className='rounded-2xl border border-red-100 bg-white px-6 py-14 text-center' role='alert'>
            <h1 className='text-2xl font-bold text-stone-900'>Restaurant details couldn&apos;t load</h1>
            <p className='mx-auto mt-2 max-w-md text-sm leading-6 text-stone-500'>{errorMessage}</p>
            <button
              type='button'
              onClick={() => setRetryCount((count) => count + 1)}
              className='mt-5 rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c83120]'
            >
              Try again
            </button>
          </div>
        ) : restaurant ? (
          <>
            <article className='overflow-hidden rounded-3xl border border-orange-100 bg-white shadow-sm'>
              <div className='grid md:grid-cols-2'>
                <img
                  src={restaurant.image}
                  alt={`${restaurant.name} restaurant`}
                  className='h-64 w-full object-cover sm:h-80 md:h-full md:min-h-[440px]'
                />
                <div className='flex flex-col justify-center p-6 sm:p-9 lg:p-12'>
                  <p className='text-sm font-bold uppercase tracking-[0.16em] text-[#e23d28]'>
                    Restaurant details
                  </p>
                  <h1 className='mt-3 text-3xl font-black tracking-tight text-stone-900 sm:text-4xl'>
                    {restaurant.name}
                  </h1>

                  <div className='mt-5 flex flex-wrap items-center gap-3'>
                    <span className='inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white'>
                      {Number.isFinite(rating) ? rating.toFixed(1) : 'N/A'}
                      <FiStar className='fill-current' size={14} />
                    </span>
                    <span className='text-sm text-stone-500'>{cuisine}</span>
                  </div>

                  {restaurant.description && (
                    <p className='mt-5 text-base leading-7 text-stone-600'>
                      {restaurant.description}
                    </p>
                  )}

                  <dl className='mt-7 divide-y divide-orange-100 border-y border-orange-100'>
                    <div className='flex items-start gap-3 py-4'>
                      <FiMapPin className='mt-0.5 shrink-0 text-lg text-[#e23d28]' />
                      <div>
                        <dt className='text-xs font-semibold uppercase tracking-wide text-stone-400'>
                          Address
                        </dt>
                        <dd className='mt-1 text-sm font-medium text-stone-800'>
                          {restaurant.address || 'Address unavailable'}
                        </dd>
                      </div>
                    </div>
                    <div className='flex items-center justify-between gap-4 py-4'>
                      <dt className='flex items-center gap-3 text-sm text-stone-500'>
                        <FiClock className='text-lg text-[#e23d28]' />
                        Delivery time
                      </dt>
                      <dd className='text-sm font-semibold text-stone-800'>
                        {restaurant.deliveryTime} min
                      </dd>
                    </div>
                    <div className='flex items-center justify-between gap-4 py-4'>
                      <dt className='text-sm text-stone-500'>Price for two</dt>
                      <dd className='text-sm font-semibold text-stone-800'>{priceLabel}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </article>

            <section className='mt-8 sm:mt-10' aria-labelledby='menu-heading'>
              <div className='mb-5'>
                <p className='text-sm font-semibold text-[#e23d28]'>Fresh from the kitchen</p>
                <h2
                  id='menu-heading'
                  className='mt-1 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl'
                >
                  Menu
                </h2>
              </div>

              {foodsLoading ? (
                <div className='rounded-2xl border border-orange-100 bg-white px-6 py-12 text-center' role='status'>
                  <span className='mx-auto block h-8 w-8 animate-spin rounded-full border-4 border-orange-100 border-t-[#e23d28]' />
                  <p className='mt-4 text-sm font-medium text-stone-600'>Loading menu...</p>
                </div>
              ) : foodsError ? (
                <div className='rounded-2xl border border-red-100 bg-white px-6 py-12 text-center' role='alert'>
                  <h3 className='text-lg font-bold text-stone-800'>Menu couldn&apos;t load</h3>
                  <p className='mx-auto mt-2 max-w-md text-sm leading-6 text-stone-500'>
                    {foodsError}
                  </p>
                  <button
                    type='button'
                    onClick={() => setFoodsRetryCount((count) => count + 1)}
                    className='mt-5 rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c83120]'
                  >
                    Retry menu
                  </button>
                </div>
              ) : foods.length === 0 ? (
                <div className='rounded-2xl border border-dashed border-orange-200 bg-white px-6 py-12 text-center'>
                  <h3 className='text-lg font-bold text-stone-800'>No menu items available yet</h3>
                  <p className='mt-2 text-sm text-stone-500'>
                    Please check back soon for this restaurant&apos;s menu.
                  </p>
                </div>
              ) : (
                <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'>
                  {foods.map((food) => {
                    const price = Number(food.price)
                    const priceText = Number.isFinite(price)
                      ? `₹${price.toLocaleString('en-IN')}`
                      : 'Price unavailable'

                    return (
                      <article
                        key={food._id}
                        className='overflow-hidden rounded-2xl border border-orange-100 bg-white shadow-sm transition hover:shadow-lg'
                      >
                        <img
                          src={food.image}
                          alt={food.name}
                          loading='lazy'
                          className='h-44 w-full object-cover sm:h-48'
                        />
                        <div className='p-4'>
                          <div className='flex items-start justify-between gap-3'>
                            <h3 className='text-lg font-bold text-stone-900'>{food.name}</h3>
                            <span
                              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${food.isVeg
                                  ? 'bg-emerald-50 text-emerald-800'
                                  : 'bg-rose-50 text-rose-800'
                                }`}
                            >
                              <span
                                className={`h-2 w-2 rounded-full ${food.isVeg ? 'bg-emerald-600' : 'bg-rose-600'
                                  }`}
                              />
                              {food.isVeg ? 'Vegetarian' : 'Non-vegetarian'}
                            </span>
                          </div>
                          {food.description && (
                            <p className='mt-2 text-sm leading-6 text-stone-500'>
                              {food.description}
                            </p>
                          )}
                          <div className='mt-4 flex items-center justify-between border-t border-stone-100 pt-3'>
                            <div>
                              <span className='block text-xs font-medium text-stone-500'>
                                {food.category || 'Menu item'}
                              </span>

                              <span className='mt-1 block font-bold text-stone-900'>
                                {priceText}
                              </span>
                            </div>

                            <button
                              type='button'
                              onClick={() => dispatch(
                                addToCart({
                                  food,
                                  restaurant
                                })
                              )}
                              disabled={!food.isAvailable}
                              className='rounded-lg bg-[#e23d28] px-5 py-2 text-sm font-bold text-white transition hover:bg-[#c83120] disabled:cursor-not-allowed disabled:opacity-50'
                            >
                              {cartItems.find(item => item.foodId === food._id)
                                ? `ADD MORE (${cartItems.find(item => item.foodId === food._id).quantity})`
                                : 'ADD'}
                            </button>
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </section>
          </>
        ) : null}
      </main>
    </div>
  )
}

export default RestaurantDetails
