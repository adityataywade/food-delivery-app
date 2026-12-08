const foodCategories = [
  { id: 'biryani', name: 'Biryani', icon: '🍛' },
  { id: 'pizza', name: 'Pizza', icon: '🍕' },
  { id: 'north-indian', name: 'North Indian', icon: '🍲' },
  { id: 'south-indian', name: 'South Indian', icon: '🥘' },
  { id: 'burgers', name: 'Burgers', icon: '🍔' },
  { id: 'chinese', name: 'Chinese', icon: '🥡' },
  { id: 'desserts', name: 'Desserts', icon: '🍰' },
  { id: 'healthy', name: 'Healthy', icon: '🥗' },
]

function CategoryList({ activeCategory, onSelect }) {
  return (
    <div className='grid grid-cols-4 gap-3 sm:grid-cols-4 sm:gap-4 lg:grid-cols-8'>
      {foodCategories.map((category) => {
        const isActive = activeCategory === category.id

        return (
          <button
            key={category.id}
            type='button'
            aria-pressed={isActive}
            onClick={() => onSelect(isActive ? 'all' : category.id)}
            className={`group flex min-w-0 flex-col items-center gap-2 rounded-2xl border p-3 text-center transition sm:p-4 ${
              isActive
                ? 'border-[#e23d28] bg-[#fff4ee] shadow-sm'
                : 'border-transparent bg-white hover:border-orange-100 hover:bg-orange-50/60'
            }`}
          >
            <span className='flex h-14 w-14 items-center justify-center rounded-full bg-[#fff4ee] text-3xl transition group-hover:scale-105 sm:h-16 sm:w-16'>
              {category.icon}
            </span>
            <span className='text-xs font-semibold text-stone-700 sm:text-sm'>
              {category.name}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export default CategoryList
