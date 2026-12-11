import { useEffect, useState } from "react";
import { isAxiosError } from "axios";
import { ClipLoader } from "react-spinners";
import {
  createOwnerRestaurant,
  fetchOwnerRestaurant,
  updateOwnerRestaurant,
} from "../../api/ownerApi";
import ImageWithFallback from "../../components/ImageWithFallback";
import Navbar from "../../components/Navbar";
import OwnerNav from "../../components/OwnerNav";

const EMPTY_FORM = {
  name: "",
  description: "",
  image: "",
  cuisineText: "",
  address: "",
  deliveryTime: "30",
  priceForTwo: "400",
  isOpen: true,
};

function OwnerRestaurant() {
  const [isNew, setIsNew] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadRestaurant = async () => {
      setLoading(true);
      setLoadError("");
      try {
        const rest = await fetchOwnerRestaurant({ signal: controller.signal });
        if (controller.signal.aborted) return;
        setIsNew(false);
        setForm({
          name: rest.name || "",
          description: rest.description || "",
          image: rest.image || "",
          cuisineText: Array.isArray(rest.cuisine)
            ? rest.cuisine.join(", ")
            : rest.cuisine || "",
          address: rest.address || "",
          deliveryTime: String(rest.deliveryTime ?? 30),
          priceForTwo: String(rest.priceForTwo ?? 400),
          isOpen: rest.isOpen !== false,
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        if (isAxiosError(error) && error.response?.status === 404) {
          setIsNew(true);
          setForm(EMPTY_FORM);
        } else {
          setLoadError(
            error.response?.data?.message ||
              error.message ||
              "Unable to load restaurant profile."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadRestaurant();
    return () => controller.abort();
  }, [retryCount]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setActionError("");
    setSuccessMessage("");

    const cuisines = form.cuisineText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (form.name.trim().length < 2) {
      setActionError("Restaurant name must be at least 2 characters");
      return;
    }
    if (!form.image.trim()) {
      setActionError("Image URL is required");
      return;
    }
    if (cuisines.length === 0) {
      setActionError("Please enter at least one cuisine");
      return;
    }
    if (form.address.trim().length < 5) {
      setActionError("Address must be at least 5 characters");
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      image: form.image.trim(),
      cuisine: cuisines,
      address: form.address.trim(),
      deliveryTime: Number(form.deliveryTime),
      priceForTwo: Number(form.priceForTwo),
      isOpen: Boolean(form.isOpen),
    };

    setSaving(true);
    try {
      const res = isNew
        ? await createOwnerRestaurant(payload)
        : await updateOwnerRestaurant(payload);
      setIsNew(false);
      setSuccessMessage(
        res.message || "Restaurant profile saved successfully"
      );
    } catch (error) {
      setActionError(
        error.response?.data?.message ||
          error.message ||
          "Unable to save restaurant profile."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fffaf7] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#e23d28]">
            Partner workspace
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-stone-900 sm:text-3xl">
            {isNew ? "Create Your Restaurant" : "Restaurant Profile"}
          </h1>
        </div>

        <OwnerNav />

        {loading ? (
          <div
            className="rounded-3xl border border-orange-100 bg-white px-6 py-16 text-center"
            role="status"
          >
            <ClipLoader size={28} color="#e23d28" />
            <p className="mt-3 text-sm text-stone-500">
              Loading restaurant profile...
            </p>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-3xl border border-red-200 bg-white px-6 py-12 text-center"
          >
            <p className="text-sm text-red-700">{loadError}</p>
            <button
              type="button"
              onClick={() => setRetryCount((c) => c + 1)}
              className="mt-4 cursor-pointer rounded-full bg-[#e23d28] px-5 py-2 text-sm font-semibold text-white"
            >
              Try again
            </button>
          </div>
        ) : (
          <section className="rounded-3xl border border-orange-100 bg-white p-6 shadow-sm sm:p-8">
            {actionError && (
              <p
                role="alert"
                className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {actionError}
              </p>
            )}
            {successMessage && (
              <p
                role="status"
                className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
              >
                {successMessage}
              </p>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="rest-name"
                    className="mb-1 block text-xs font-semibold text-stone-700"
                  >
                    Restaurant Name
                  </label>
                  <input
                    id="rest-name"
                    type="text"
                    value={form.name}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, name: e.target.value }))
                    }
                    required
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="rest-cuisines"
                    className="mb-1 block text-xs font-semibold text-stone-700"
                  >
                    Cuisines (comma separated)
                  </label>
                  <input
                    id="rest-cuisines"
                    type="text"
                    value={form.cuisineText}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        cuisineText: e.target.value,
                      }))
                    }
                    placeholder="Indian, North Indian, Biryani"
                    required
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="rest-description"
                  className="mb-1 block text-xs font-semibold text-stone-700"
                >
                  Description
                </label>
                <textarea
                  id="rest-description"
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="rest-address"
                    className="mb-1 block text-xs font-semibold text-stone-700"
                  >
                    Address
                  </label>
                  <input
                    id="rest-address"
                    type="text"
                    value={form.address}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, address: e.target.value }))
                    }
                    required
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="rest-image"
                    className="mb-1 block text-xs font-semibold text-stone-700"
                  >
                    Cover Image URL
                  </label>
                  <input
                    id="rest-image"
                    type="url"
                    value={form.image}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, image: e.target.value }))
                    }
                    required
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
                  />
                </div>
              </div>

              {form.image && (
                <div className="overflow-hidden rounded-2xl border border-orange-100">
                  <ImageWithFallback
                    src={form.image}
                    alt="Restaurant preview"
                    className="h-44 w-full object-cover"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="rest-delivery"
                    className="mb-1 block text-xs font-semibold text-stone-700"
                  >
                    Delivery Time (mins)
                  </label>
                  <input
                    id="rest-delivery"
                    type="number"
                    min={5}
                    max={180}
                    value={form.deliveryTime}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        deliveryTime: e.target.value,
                      }))
                    }
                    required
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="rest-price"
                    className="mb-1 block text-xs font-semibold text-stone-700"
                  >
                    Price for Two (₹)
                  </label>
                  <input
                    id="rest-price"
                    type="number"
                    min={50}
                    max={50000}
                    value={form.priceForTwo}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        priceForTwo: e.target.value,
                      }))
                    }
                    required
                    className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
                  />
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-stone-700">
                    <input
                      type="checkbox"
                      checked={form.isOpen}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          isOpen: e.target.checked,
                        }))
                      }
                      className="h-4 w-4 accent-[#e23d28]"
                    />
                    Accepting orders (Open)
                  </label>
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[#e23d28] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c83120] disabled:opacity-60"
              >
                {saving ? (
                  <ClipLoader size={16} color="white" />
                ) : isNew ? (
                  "Create Restaurant"
                ) : (
                  "Save Changes"
                )}
              </button>
            </form>
          </section>
        )}
      </main>
    </div>
  );
}

export default OwnerRestaurant;
