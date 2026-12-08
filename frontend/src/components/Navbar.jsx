import { useState } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { FiMapPin, FiMenu, FiShoppingBag, FiUser, FiX } from 'react-icons/fi'
import { selectCartCount } from '../redux/cartSlice'

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)
  const cartCount = useSelector(selectCartCount)
  const userData = useSelector((state) => state.user.userData)
  const profileName =
    userData?.fullName ||
    userData?.user?.fullName ||
    userData?.name ||
    'Sign in'

  return (
    <header className='sticky top-0 z-30 border-b border-orange-100 bg-white/95 backdrop-blur'>
      <nav className='mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8'>
        <Link
          to='/'
          className='shrink-0 text-3xl font-black tracking-tight text-[#e23d28]'
          aria-label='Zomato home'
        >
          zomato
        </Link>

        <button
          type='button'
          className='hidden min-w-0 items-center gap-2 rounded-xl border border-orange-100 px-3 py-2 text-left transition hover:border-orange-300 sm:flex'
          aria-label='Delivery location'
        >
          <FiMapPin className='shrink-0 text-xl text-[#e23d28]' />
          <span className='min-w-0'>
            <span className='block text-xs text-stone-500'>Delivering to</span>
            <span className='block truncate text-sm font-semibold text-stone-800'>
              Bengaluru, India
            </span>
          </span>
        </button>

        <div className='hidden items-center gap-3 sm:flex'>
          <Link
            to={userData ? '/' : '/signin'}
            className='flex max-w-44 items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-orange-50'
          >
            <FiUser className='shrink-0 text-lg text-[#e23d28]' />
            <span className='truncate'>{profileName}</span>
          </Link>
          <button
            type='button'
            aria-label='Shopping cart'
            className='relative flex h-10 w-10 items-center justify-center rounded-full bg-[#fff4ee] text-[#e23d28] transition hover:bg-orange-100'
          >
            <FiShoppingBag className='text-lg' />
            <span className='absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#e23d28] px-1 text-[10px] font-bold text-white'>
              {cartCount}
            </span>
          </button>
        </div>

        <button
          type='button'
          className='flex h-10 w-10 items-center justify-center rounded-full text-stone-700 hover:bg-orange-50 sm:hidden'
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <FiX size={21} /> : <FiMenu size={21} />}
        </button>
      </nav>

      {menuOpen && (
        <div className='border-t border-orange-100 bg-white px-4 py-4 sm:hidden'>
          <p className='mb-3 flex items-center gap-2 text-sm text-stone-600'>
            <FiMapPin className='text-[#e23d28]' />
            Delivering to <span className='font-semibold text-stone-800'>Bengaluru, India</span>
          </p>
          <div className='flex items-center justify-between'>
            <Link
              to={userData ? '/' : '/signin'}
              onClick={() => setMenuOpen(false)}
              className='flex items-center gap-2 py-2 text-sm font-medium text-stone-700'
            >
              <FiUser className='text-[#e23d28]' />
              {profileName}
            </Link>
            <button
              type='button'
              aria-label='Shopping cart'
              className='flex items-center gap-2 rounded-full bg-[#fff4ee] px-4 py-2 text-sm font-semibold text-[#e23d28]'
            >
              <FiShoppingBag />
              Cart ({cartCount})
            </button>
          </div>
        </div>
      )}
    </header>
  )
}

export default Navbar
