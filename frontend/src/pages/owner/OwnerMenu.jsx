import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { Link } from "react-router-dom";
import { ClipLoader } from "react-spinners";
import {
  createOwnerFood,
  deleteOwnerFood,
  fetchOwnerFoods,
  toggleOwnerFoodAvailability,
  updateOwnerFood,
} from "../../api/ownerApi";
import ConfirmDialog from "../../components/ConfirmDialog";
import ImageWithFallback from "../../components/ImageWithFallback";
import Navbar from "../../components/Navbar";
import OwnerNav from "../../components/OwnerNav";
import Pagination from "../../components/Pagination";
import { formatCurrency } from "../../utils/orderFormatting";

const EMPTY_FOOD_FORM = {
  name: "",
  description: "",
  price: "",
  category: "",
  image: "",
  isVeg: true,
  isAvailable: true,
};

const SUGGESTED_CATEGORIES = [
  "Starters",
  "Main Course",
  "Breads",
  "Rice & Biryani",
  "Snacks",
  "Desserts",
  "Beverages",
];

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(String(value || "").trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function OwnerMenu() {
  const [foods, setFoods] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    totalPages: 0,
    totalFoods: 0,
  });

  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [vegFilter, setVegFilter] = useState("all");
  const [availabilityFilter, setAvailabilityFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [noRestaurant, setNoRestaurant] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editingFoodId, setEditingFoodId] = useState(null);
  const [foodForm, setFoodForm] = useState(EMPTY_FOOD_FORM);
  const [formSaving, setFormSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [togglingFoodId, setTogglingFoodId] = useState(null);
  const [foodToDelete, setFoodToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery((prev) => {
        const next = searchInput.trim();
        if (prev !== next) {
          setPage(1);
        }
        return next;
      });
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();

    const loadFoods = async () => {
      setLoading(true);
      setLoadError("");
      setNoRestaurant(false);

      try {
        const data = await fetchOwnerFoods(
          {
            q: debouncedQuery,
            category: categoryFilter,
            isVeg: vegFilter,
            isAvailable: availabilityFilter,
            page,
            limit: 12,
          },
          { signal: controller.signal }
        );

        if (controller.signal.aborted) return;
        setFoods(Array.isArray(data.foods) ? data.foods : []);
        setCategories(Array.isArray(data.categories) ? data.categories : []);
        setPagination(
          data.pagination || { currentPage: 1, totalPages: 0, totalFoods: 0 }
        );
      } catch (error) {
        if (controller.signal.aborted) return;
        if (isAxiosError(error) && error.response?.status === 404) {
          setNoRestaurant(true);
        } else {
          setLoadError(
            error.response?.data?.message ||
              error.message ||
              "Unable to load menu items."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadFoods();
    return () => controller.abort();
  }, [
    debouncedQuery,
    categoryFilter,
    vegFilter,
    availabilityFilter,
    page,
    refreshKey,
  ]);

  const openAddForm = () => {
    setEditingFoodId(null);
    setFoodForm(EMPTY_FOOD_FORM);
    setActionError("");
    setSuccessMessage("");
    setFormOpen(true);
  };

  const openEditForm = (food) => {
    setEditingFoodId(food._id);
    setFoodForm({
      name: food.name || "",
      description: food.description || "",
      price: String(food.price ?? ""),
      category: food.category || "",
      image: food.image || "",
      isVeg: food.isVeg !== false,
      isAvailable: food.isAvailable !== false,
    });
    setActionError("");
    setSuccessMessage("");
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingFoodId(null);
    setFoodForm(EMPTY_FOOD_FORM);
    setActionError("");
  };

  const handleSaveFood = async (event) => {
    event.preventDefault();
    setActionError("");
    setSuccessMessage("");

    const trimmedName = foodForm.name.trim();
    const trimmedCategory = foodForm.category.trim();
    const trimmedImage = foodForm.image.trim();
    const trimmedDescription = foodForm.description.trim();
    const numericPrice = Number(foodForm.price);

    if (trimmedName.length < 2) {
      setActionError("Food name must be at least 2 characters.");
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 1 || numericPrice > 100000) {
      setActionError("Price must be between Rs. 1 and Rs. 100000.");
      return;
    }
    if (trimmedCategory.length < 2) {
      setActionError("Category must be at least 2 characters.");
      return;
    }
    if (!isValidHttpUrl(trimmedImage)) {
      setActionError("Image URL must be a valid http or https URL.");
      return;
    }

    const payload = {
      name: trimmedName,
      description: trimmedDescription,
      price: numericPrice,
      category: trimmedCategory,
      image: trimmedImage,
      isVeg: Boolean(foodForm.isVeg),
      isAvailable: Boolean(foodForm.isAvailable),
    };

    setFormSaving(true);
    try {
      if (editingFoodId) {
        const res = await updateOwnerFood(editingFoodId, payload);
        setSuccessMessage(res.message || "Food item updated successfully.");
      } else {
        const res = await createOwnerFood(payload);
        setSuccessMessage(res.message || "Food item added successfully.");
      }
      closeForm();
      setRefreshKey((k) => k + 1);
    } catch (error) {
      setActionError(
        error.response?.data?.message ||
          error.message ||
          "Unable to save food item."
      );
    } finally {
      setFormSaving(false);
    }
  };

  const handleToggleAvailability = async (food) => {
    if (togglingFoodId) return;
    setTogglingFoodId(food._id);
    setActionError("");
    setSuccessMessage("");

    try {
      const nextAvailability = !food.isAvailable;
      const res = await toggleOwnerFoodAvailability(food._id, nextAvailability);
      setFoods((prev) =>
        prev.map((item) => (item._id === food._id ? res.food : item))
      );
      setSuccessMessage(
        `${food.name} marked as ${nextAvailability ? "available" : "unavailable"}.`
      );
    } catch (error) {
      setActionError(
        error.response?.data?.message ||
          error.message ||
          "Unable to update item availability."
      );
    } finally {
      setTogglingFoodId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!foodToDelete || deleting) return;
    setDeleting(true);
    setActionError("");
    setSuccessMessage("");

    try {
      const res = await deleteOwnerFood(foodToDelete._id);
      setSuccessMessage(
        res.message || `${foodToDelete.name} deleted from menu.`
      );
      setFoodToDelete(null);
      setRefreshKey((k) => k + 1);
    } catch (error) {
      setActionError(
        error.response?.data?.message ||
          error.message ||
          "Unable to delete food item."
      );
    } finally {
      setDeleting(false);
    }
  };

  const categoryChoices = Array.from(
    new Set([...categories, ...SUGGESTED_CATEGORIES])
  );

  return (
    <div className="min-h-screen bg-[#fffaf7] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#e23d28]">
              Partner workspace
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-stone-900 sm:text-3xl">
              Menu Management
            </h1>
          </div>

          {!noRestaurant && !loadError ? (
            <button
              type="button"
              onClick={openAddForm}
              className="cursor-pointer rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c83120]"
            >
              + Add dish
            </button>
          ) : null}
        </div>

        <OwnerNav />

        {successMessage ? (
          <div
            role="status"
            className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            {successMessage}
          </div>
        ) : null}

        {actionError && !formOpen ? (
          <div
            role="alert"
            className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
          >
            {actionError}
          </div>
        ) : null}

        {formOpen ? (
          <section className="mb-6 rounded-3xl border border-orange-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-4">
              <h2 className="text-lg font-bold text-stone-900">
                {editingFoodId ? "Edit dish" : "Add new dish"}
              </h2>
              <button
                type="button"
                onClick={closeForm}
                className="cursor-pointer text-sm font-semibold text-stone-500 hover:text-stone-800"
              >
                Cancel
              </button>
            </div>

            {actionError ? (
              <div
                role="alert"
                className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
              >
                {actionError}
              </div>
            ) : null}

            <form onSubmit={handleSaveFood} className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="food-name"
                  className="mb-1.5 block text-sm font-semibold text-stone-700"
                >
                  Dish Name
                </label>
                <input
                  id="food-name"
                  type="text"
                  required
                  value={foodForm.name}
                  onChange={(e) =>
                    setFoodForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder="e.g. Paneer Butter Masala"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#e23d28]"
                />
              </div>

              <div>
                <label
                  htmlFor="food-price"
                  className="mb-1.5 block text-sm font-semibold text-stone-700"
                >
                  Price (Rs.)
                </label>
                <input
                  id="food-price"
                  type="number"
                  min={1}
                  max={100000}
                  step="0.01"
                  required
                  value={foodForm.price}
                  onChange={(e) =>
                    setFoodForm((prev) => ({ ...prev, price: e.target.value }))
                  }
                  placeholder="e.g. 240"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#e23d28]"
                />
              </div>

              <div>
                <label
                  htmlFor="food-category"
                  className="mb-1.5 block text-sm font-semibold text-stone-700"
                >
                  Category
                </label>
                <input
                  id="food-category"
                  type="text"
                  list="owner-food-categories"
                  required
                  value={foodForm.category}
                  onChange={(e) =>
                    setFoodForm((prev) => ({
                      ...prev,
                      category: e.target.value,
                    }))
                  }
                  placeholder="e.g. Main Course"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#e23d28]"
                />
                <datalist id="owner-food-categories">
                  {categoryChoices.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>

              <div>
                <label
                  htmlFor="food-image"
                  className="mb-1.5 block text-sm font-semibold text-stone-700"
                >
                  Image URL (http/https)
                </label>
                <input
                  id="food-image"
                  type="url"
                  required
                  value={foodForm.image}
                  onChange={(e) =>
                    setFoodForm((prev) => ({ ...prev, image: e.target.value }))
                  }
                  placeholder="https://images.unsplash.com/..."
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#e23d28]"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="food-description"
                  className="mb-1.5 block text-sm font-semibold text-stone-700"
                >
                  Description (optional)
                </label>
                <textarea
                  id="food-description"
                  rows={2}
                  maxLength={500}
                  value={foodForm.description}
                  onChange={(e) =>
                    setFoodForm((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  placeholder="Rich tomato-cashew gravy with soft cottage cheese cubes..."
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-[#e23d28]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-6 sm:col-span-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-stone-700">
                  <input
                    type="checkbox"
                    checked={foodForm.isVeg}
                    onChange={(e) =>
                      setFoodForm((prev) => ({
                        ...prev,
                        isVeg: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Vegetarian dish
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-stone-700">
                  <input
                    type="checkbox"
                    checked={foodForm.isAvailable}
                    onChange={(e) =>
                      setFoodForm((prev) => ({
                        ...prev,
                        isAvailable: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#e23d28]"
                  />
                  Available for ordering
                </label>
              </div>

              <div className="flex justify-end gap-3 sm:col-span-2">
                <button
                  type="button"
                  onClick={closeForm}
                  className="cursor-pointer rounded-full border border-stone-300 px-5 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSaving}
                  className="cursor-pointer rounded-full bg-[#e23d28] px-6 py-2 text-sm font-semibold text-white transition hover:bg-[#c83120] disabled:opacity-50"
                >
                  {formSaving
                    ? "Saving..."
                    : editingFoodId
                      ? "Save changes"
                      : "Create dish"}
                </button>
              </div>
            </form>
          </section>
        ) : null}

        {!noRestaurant ? (
          <section className="mb-6 rounded-3xl border border-orange-100 bg-white p-4 shadow-sm">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="menu-search"
                  className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-500"
                >
                  Search Menu
                </label>
                <input
                  id="menu-search"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search dish name..."
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
                />
              </div>

              <div>
                <label
                  htmlFor="menu-category"
                  className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-500"
                >
                  Category
                </label>
                <select
                  id="menu-category"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
                >
                  <option value="all">All categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="menu-diet"
                  className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-500"
                >
                  Dietary
                </label>
                <select
                  id="menu-diet"
                  value={vegFilter}
                  onChange={(e) => {
                    setVegFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
                >
                  <option value="all">All</option>
                  <option value="true">Veg only</option>
                  <option value="false">Non-Veg only</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="menu-availability"
                  className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-500"
                >
                  Availability
                </label>
                <select
                  id="menu-availability"
                  value={availabilityFilter}
                  onChange={(e) => {
                    setAvailabilityFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
                >
                  <option value="all">All items</option>
                  <option value="true">Available</option>
                  <option value="false">Unavailable</option>
                </select>
              </div>
            </div>
          </section>
        ) : null}

        {loading ? (
          <div
            className="rounded-3xl border border-orange-100 bg-white px-6 py-16 text-center"
            role="status"
          >
            <ClipLoader size={28} color="#e23d28" />
            <p className="mt-3 text-sm text-stone-500">
              Loading menu items...
            </p>
          </div>
        ) : noRestaurant ? (
          <div className="rounded-3xl border border-dashed border-orange-200 bg-white px-6 py-14 text-center">
            <h2 className="text-xl font-bold text-stone-900">
              Create your restaurant first
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-stone-500">
              Set up your restaurant profile before adding menu items.
            </p>
            <Link
              to="/owner/restaurant"
              className="mt-6 inline-block rounded-full bg-[#e23d28] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#c83120]"
            >
              Set up restaurant
            </Link>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-3xl border border-red-200 bg-white px-6 py-12 text-center"
          >
            <h2 className="text-lg font-bold text-stone-900">
              Could not load menu
            </h2>
            <p className="mt-2 text-sm text-stone-600">{loadError}</p>
            <button
              type="button"
              onClick={() => setRefreshKey((k) => k + 1)}
              className="mt-5 cursor-pointer rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Try again
            </button>
          </div>
        ) : foods.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-orange-200 bg-white px-6 py-14 text-center">
            <h2 className="text-lg font-bold text-stone-900">
              No menu items found
            </h2>
            <p className="mt-2 text-sm text-stone-500">
              {debouncedQuery ||
              categoryFilter !== "all" ||
              vegFilter !== "all" ||
              availabilityFilter !== "all"
                ? "Try adjusting your search or filter criteria."
                : "Add your first dish to start receiving customer orders."}
            </p>
            {!formOpen ? (
              <button
                type="button"
                onClick={openAddForm}
                className="mt-5 cursor-pointer rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#c83120]"
              >
                + Add dish
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <p className="mb-3 text-sm font-medium text-stone-500">
              Showing {foods.length} of {pagination.totalFoods} dish
              {pagination.totalFoods === 1 ? "" : "es"}
            </p>

            <div className="grid gap-4 md:grid-cols-2">
              {foods.map((food) => (
                <article
                  key={food._id}
                  className="flex flex-col justify-between gap-4 rounded-3xl border border-orange-100 bg-white p-4 shadow-sm"
                >
                  <div className="flex gap-4">
                    <ImageWithFallback
                      src={food.image}
                      alt={food.name}
                      className="h-24 w-24 shrink-0 rounded-2xl object-cover"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            food.isVeg
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-red-100 text-red-800"
                          }`}
                        >
                          {food.isVeg ? "Veg" : "Non-Veg"}
                        </span>
                        <span className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
                          {food.category}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            food.isAvailable
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-stone-200 text-stone-700"
                          }`}
                        >
                          {food.isAvailable ? "Available" : "Unavailable"}
                        </span>
                      </div>

                      <h2 className="mt-1.5 truncate text-base font-bold text-stone-900">
                        {food.name}
                      </h2>
                      <p className="text-sm font-bold text-[#e23d28]">
                        {formatCurrency(food.price)}
                      </p>
                      {food.description ? (
                        <p className="mt-1 line-clamp-2 text-xs text-stone-500">
                          {food.description}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-stone-100 pt-3">
                    <button
                      type="button"
                      disabled={togglingFoodId === food._id}
                      onClick={() => handleToggleAvailability(food)}
                      className="cursor-pointer rounded-full border border-stone-200 px-3.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                    >
                      {togglingFoodId === food._id
                        ? "Updating..."
                        : food.isAvailable
                          ? "Mark Unavailable"
                          : "Mark Available"}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditForm(food)}
                      className="cursor-pointer rounded-full border border-orange-200 bg-orange-50 px-3.5 py-1.5 text-xs font-semibold text-[#c83120] hover:bg-orange-100"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => setFoodToDelete(food)}
                      className="cursor-pointer rounded-full border border-red-200 px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <Pagination
              currentPage={pagination.currentPage}
              totalPages={pagination.totalPages}
              onPageChange={setPage}
              disabled={loading}
              label="Menu pagination"
            />
          </>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(foodToDelete)}
        title="Delete dish"
        message={
          foodToDelete
            ? `Are you sure you want to remove "${foodToDelete.name}" from your menu? Historical orders will still preserve its name and price.`
            : ""
        }
        confirmLabel="Delete dish"
        cancelLabel="Keep dish"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleting) setFoodToDelete(null);
        }}
      />
    </div>
  );
}

export default OwnerMenu;
