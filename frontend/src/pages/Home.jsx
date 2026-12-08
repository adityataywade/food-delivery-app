import { useEffect, useMemo, useState } from 'react'
import { isAxiosError } from 'axios'
import { FiArrowDown, FiSliders } from 'react-icons/fi'
import apiClient from '../api/client'
import CategoryList from '../components/CategoryList'
import Navbar from '../components/Navbar'
import RestaurantCard from '../components/RestaurantCard'
import SearchBar from '../components/SearchBar'

const categoryMatchers = [
  ['biryani', /\bbiryani\b/i],
  ['pizza', /\bpizza\b/i],
  ['north-indian', /\b(north indian|mughlai|punjabi)\b/i],
  ['south-indian', /\b(south indian|dosa|idli|tamil|kerala)\b/i],
  ['burgers', /\bburgers?\b/i],
  ['chinese', /\b(chinese|asian|noodles?|momos?)\b/i],
  ['desserts', /\b(desserts?|bakery|cakes?|sweets?|ice cream)\b/i],
  ['healthy', /\b(healthy|salads?|vegan|mediterranean)\b/i],
]

function normalizeRestaurant(restaurant) {
  const cuisines = Array.isArray(restaurant.cuisine)
    ? restaurant.cuisine.filter((cuisine) => typeof cuisine === 'string')
    : typeof restaurant.cuisine === 'string'
      ? [restaurant.cuisine]
      : []
  const categorySource = cuisines.join(' ')
  const rating = Number(restaurant.rating)

  return {
    id: restaurant._id || restaurant.id || restaurant.name,
    name: restaurant.name || 'Restaurant',
    image: restaurant.image || '',
    cuisine: cuisines.join(', '),
    categories: categoryMatchers
      .filter(([, matcher]) => matcher.test(categorySource))
      .map(([category]) => category),
    rating: Number.isFinite(rating) ? rating : 0,
    deliveryTime: Number(restaurant.deliveryTime),
    priceForTwo: Number(restaurant.priceForTwo),
    area: restaurant.address || '',
    description: restaurant.description || '',
  }
}

function Home() {
  const [restaurants, setRestaurants] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState('all')
  const [topRatedOnly, setTopRatedOnly] = useState(false)
  const [sortBy, setSortBy] = useState('recommended')

  useEffect(() => {
    const controller = new AbortController()

    const fetchRestaurants = async () => {
      setIsLoading(true)
      setErrorMessage('')

      try {
        const { data } = await apiClient.get('/api/restaurant/all', {
          signal: controller.signal,
        })

        if (data?.success === false) {
          throw new Error(data.message || 'The restaurant request failed.')
        }

        if (!Array.isArray(data?.restaurants)) {
          throw new Error('The restaurant service returned an unexpected response.')
        }

        setRestaurants(data.restaurants.map(normalizeRestaurant))
      } catch (error) {
        if (controller.signal.aborted) return

        setErrorMessage(
          error.response?.data?.message ||
            (isAxiosError(error)
              ? 'Unable to load restaurants. Check your connection and try again.'
              : error.message || 'Unable to load restaurants. Please try again.')
        )
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    fetchRestaurants()

    return () => controller.abort()
  }, [retryCount])

  const visibleRestaurants = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    const filteredRestaurants = restaurants.filter((restaurant) => {
      const matchesSearch =
        !query ||
        [
          restaurant.name,
          restaurant.cuisine,
          restaurant.area,
          restaurant.description,
          ...(restaurant.popularItems || []),
        ]
          .join(' ')
          .toLowerCase()
          .includes(query)
      const matchesCategory =
        activeCategory === 'all' || restaurant.categories.includes(activeCategory)
      const matchesRating = !topRatedOnly || restaurant.rating >= 4

      return matchesSearch && matchesCategory && matchesRating
    })

    return filteredRestaurants.sort((first, second) => {
      if (sortBy === 'rating') return second.rating - first.rating
      if (sortBy === 'delivery') return first.deliveryTime - second.deliveryTime
      return 0
    })
  }, [activeCategory, restaurants, searchQuery, sortBy, topRatedOnly])

  return (
    <div className='min-h-screen bg-[#fffaf7] text-stone-900'>
      <Navbar />

      <main>
        <section className='relative overflow-hidden bg-gradient-to-br from-[#fff0e8] via-[#fff8f1] to-[#ffe1cf]'>
          <div className='pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-white/50 blur-3xl' />
          <div className='relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20'>
            <p className='mb-3 text-sm font-bold uppercase tracking-[0.2em] text-[#e23d28]'>
              Good food, good mood
            </p>
            <h1 className='max-w-3xl text-4xl font-black leading-tight tracking-tight text-stone-900 sm:text-5xl lg:text-6xl'>
              Your next favorite meal is just a few taps away.
            </h1>
            <p className='mt-4 max-w-xl text-base leading-7 text-stone-600 sm:text-lg'>
              Find the best local restaurants and get the flavors you love delivered fresh.
            </p>
            <div className='mt-8 max-w-3xl'>
              <SearchBar value={searchQuery} onChange={setSearchQuery} />
            </div>
            <p className='mt-4 text-sm text-stone-500'>
              Popular: <span className='font-medium text-stone-700'>Biryani · Pizza · Dosa</span>
            </p>
          </div>
        </section>

        <section className='mx-auto max-w-7xl px-4 py-9 sm:px-6 sm:py-12 lg:px-8'>
          <div className='mb-5 flex items-end justify-between gap-4'>
            <div>
              <p className='text-sm font-semibold text-[#e23d28]'>A little something for everyone</p>
              <h2 className='mt-1 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl'>
                Explore by category
              </h2>
            </div>
            {activeCategory !== 'all' && (
              <button
                type='button'
                onClick={() => setActiveCategory('all')}
                className='shrink-0 text-sm font-semibold text-[#e23d28] hover:underline'
              >
                Clear filter
              </button>
            )}
          </div>
          <CategoryList activeCategory={activeCategory} onSelect={setActiveCategory} />
        </section>

        <section className='mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8'>
          <div className='mb-5 flex flex-col gap-4 border-t border-orange-100 pt-8 sm:flex-row sm:items-end sm:justify-between'>
            <div>
              <p className='text-sm font-semibold text-[#e23d28]'>Picked for you</p>
              <h2 className='mt-1 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl'>
                Restaurants near you
              </h2>
              <p className='mt-1 text-sm text-stone-500' aria-live='polite'>
                {isLoading
                  ? 'Loading restaurants...'
                  : errorMessage
                    ? 'Restaurant results are unavailable'
                    : `${visibleRestaurants.length} ${
                        visibleRestaurants.length === 1 ? 'place' : 'places'
                      } to explore`}
              </p>
            </div>

            <div className='flex flex-wrap items-center gap-2'>
              <button
                type='button'
                aria-pressed={topRatedOnly}
                onClick={() => setTopRatedOnly((enabled) => !enabled)}
                className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition ${
                  topRatedOnly
                    ? 'border-[#e23d28] bg-[#fff0e8] text-[#c83120]'
                    : 'border-stone-200 bg-white text-stone-700 hover:border-orange-200'
                }`}
              >
                <FiSliders />
                Rating 4.0+
              </button>
              <label className='flex items-center gap-2 rounded-full border border-stone-200 bg-white px-4 py-2 text-sm text-stone-700'>
                <FiArrowDown className='text-[#e23d28]' />
                <span className='sr-only'>Sort restaurants by</span>
                <select
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value)}
                  className='cursor-pointer bg-transparent font-medium outline-none'
                  aria-label='Sort restaurants'
                >
                  <option value='recommended'>Recommended</option>
                  <option value='rating'>Top rated</option>
                  <option value='delivery'>Fastest delivery</option>
                </select>
              </label>
            </div>
          </div>

          {isLoading ? (
            <div
              className='rounded-2xl border border-orange-100 bg-white px-6 py-14 text-center'
              role='status'
            >
              <span className='mx-auto block h-8 w-8 animate-spin rounded-full border-4 border-orange-100 border-t-[#e23d28]' />
              <p className='mt-4 text-sm font-medium text-stone-600'>Finding delicious places...</p>
            </div>
          ) : errorMessage ? (
            <div
              className='rounded-2xl border border-red-100 bg-white px-6 py-12 text-center'
              role='alert'
            >
              <h3 className='text-xl font-bold text-stone-800'>Restaurants couldn&apos;t load</h3>
              <p className='mx-auto mt-2 max-w-md text-sm leading-6 text-stone-500'>
                {errorMessage}
              </p>
              <button
                type='button'
                onClick={() => setRetryCount((count) => count + 1)}
                className='mt-5 rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c83120]'
              >
                Try again
              </button>
            </div>
          ) : restaurants.length === 0 ? (
            <div className='rounded-2xl border border-dashed border-orange-200 bg-white px-6 py-14 text-center'>
              <span className='text-4xl' role='img' aria-label='Empty plate'>
                🍽️
              </span>
              <h3 className='mt-4 text-xl font-bold text-stone-800'>
                No restaurants available yet
              </h3>
              <p className='mx-auto mt-2 max-w-md text-sm leading-6 text-stone-500'>
                Check back soon to discover restaurants near you.
              </p>
            </div>
          ) : visibleRestaurants.length > 0 ? (
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4'>
              {visibleRestaurants.map((restaurant) => (
                <RestaurantCard key={restaurant.id} restaurant={restaurant} />
              ))}
            </div>
          ) : (
            <div className='rounded-2xl border border-dashed border-orange-200 bg-white px-6 py-14 text-center'>
              <span className='text-4xl' role='img' aria-label='Empty plate'>
                🍽️
              </span>
              <h3 className='mt-4 text-xl font-bold text-stone-800'>No matches on the menu</h3>
              <p className='mx-auto mt-2 max-w-md text-sm leading-6 text-stone-500'>
                Try another dish or restaurant name, or clear your filters to see all the delicious
                options nearby.
              </p>
              <button
                type='button'
                onClick={() => {
                  setSearchQuery('')
                  setActiveCategory('all')
                  setTopRatedOnly(false)
                }}
                className='mt-5 rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c83120]'
              >
                Clear search and filters
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}

export default Home
