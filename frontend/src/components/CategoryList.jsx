const foodCategories = [
  { id: "North Indian", name: "North Indian", icon: "🍲" },
  { id: "Chinese", name: "Chinese", icon: "🥡" },
  { id: "Pizza", name: "Pizza", icon: "🍕" },
  { id: "Italian", name: "Italian", icon: "🍝" },
  { id: "Biryani", name: "Biryani", icon: "🍛" },
  { id: "South Indian", name: "South Indian", icon: "🥘" },
  { id: "Burgers", name: "Burgers", icon: "🍔" },
  { id: "Desserts", name: "Desserts", icon: "🍰" },
];

function CategoryList({ activeCategory, onSelect }) {
  return (
    <div className="grid grid-cols-4 gap-3 sm:grid-cols-4 sm:gap-4 lg:grid-cols-8">
      {foodCategories.map((category) => {
        const isActive = activeCategory === category.id;

        return (
          <button
            key={category.id}
            type="button"
            aria-pressed={isActive}
            onClick={() => onSelect(isActive ? "all" : category.id)}
            className={`group flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-2xl border p-3 text-center transition sm:p-4 ${
              isActive
                ? "border-[#e23d28] bg-[#fff4ee] shadow-sm"
                : "border-transparent bg-white hover:border-orange-100 hover:bg-orange-50/60"
            }`}
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#fff4ee] text-3xl transition group-hover:scale-105 sm:h-16 sm:w-16">
              {category.icon}
            </span>
            <span className="text-xs font-semibold text-stone-700 sm:text-sm">
              {category.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default CategoryList;
