import { FiSearch } from 'react-icons/fi'

function SearchBar({ value, onChange }) {
  return (
    <label className='flex w-full items-center gap-3 rounded-2xl border border-orange-100 bg-white px-4 py-3 shadow-lg shadow-orange-900/5 transition focus-within:border-[#e23d28] focus-within:ring-4 focus-within:ring-orange-100 sm:px-5 sm:py-4'>
      <FiSearch className='shrink-0 text-xl text-[#e23d28]' aria-hidden='true' />
      <input
        type='search'
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder='Search restaurants, dishes, or cuisines'
        aria-label='Search restaurants, dishes, or cuisines'
        className='min-w-0 flex-1 bg-transparent text-sm text-stone-800 outline-none placeholder:text-stone-400 sm:text-base'
      />
      <span className='hidden border-l border-stone-200 pl-4 text-sm text-stone-400 md:block'>
        Try “biryani”
      </span>
    </label>
  )
}

export default SearchBar
