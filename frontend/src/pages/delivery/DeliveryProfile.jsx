import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { ClipLoader } from "react-spinners";
import {
  fetchDeliveryProfile,
  getDeliveryErrorInfo,
  updateDeliveryProfile,
} from "../../api/deliveryApi";
import AvailabilityToggle from "../../components/delivery/AvailabilityToggle";
import DeliveryLayout from "../../components/delivery/DeliveryLayout";
import { setUserData } from "../../redux/userSlice";

const VEHICLE_OPTIONS = [
  { value: "", label: "Select vehicle type" },
  { value: "bike", label: "Bike" },
  { value: "scooter", label: "Scooter" },
  { value: "bicycle", label: "Bicycle" },
  { value: "other", label: "Other" },
];

const MOBILE_REGEX = /^\d{10}$/;
const VEHICLE_NUMBER_REGEX = /^[A-Z0-9 -]{0,20}$/;

function DeliveryProfile() {
  const dispatch = useDispatch();

  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({
    fullName: "",
    mobile: "",
    vehicleType: "",
    vehicleNumber: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadProfile = async () => {
      setLoading(true);
      setLoadError("");
      try {
        const user = await fetchDeliveryProfile({ signal: controller.signal });
        if (controller.signal.aborted) return;
        setProfile(user);
        setForm({
          fullName: user.fullName || "",
          mobile: user.mobile || "",
          vehicleType: user.deliveryProfile?.vehicleType || "",
          vehicleNumber: user.deliveryProfile?.vehicleNumber || "",
        });
        dispatch(setUserData(user));
      } catch (error) {
        if (controller.signal.aborted) return;
        const info = getDeliveryErrorInfo(
          error,
          "Unable to load delivery profile."
        );
        setLoadError(info.message);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadProfile();
    return () => controller.abort();
  }, [dispatch, refreshKey]);

  const handleToggleAvailability = async (nextAvailable) => {
    if (toggling) return;
    setToggling(true);
    setActionError("");
    setSuccessMessage("");

    try {
      const res = await updateDeliveryProfile({ isAvailable: nextAvailable });
      if (res?.user) {
        setProfile(res.user);
        dispatch(setUserData(res.user));
      }
      setSuccessMessage(
        nextAvailable
          ? "You are now ONLINE and ready for deliveries."
          : "You are now OFFLINE."
      );
    } catch (error) {
      const info = getDeliveryErrorInfo(
        error,
        "Unable to update availability."
      );
      setActionError(info.message);
    } finally {
      setToggling(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setActionError("");
    setSuccessMessage("");

    const trimmedName = form.fullName.trim().replace(/\s+/g, " ");
    const trimmedMobile = form.mobile.trim();
    const normalizedVehicleNum = form.vehicleNumber
      .trim()
      .toUpperCase()
      .replace(/\s+/g, " ");

    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setActionError("Full name must be between 2 and 80 characters.");
      return;
    }
    if (!MOBILE_REGEX.test(trimmedMobile)) {
      setActionError("Mobile number must be exactly 10 digits.");
      return;
    }
    if (!VEHICLE_NUMBER_REGEX.test(normalizedVehicleNum)) {
      setActionError(
        "Vehicle number may contain at most 20 alphanumeric characters, spaces, or hyphens."
      );
      return;
    }

    setSaving(true);
    try {
      const res = await updateDeliveryProfile({
        fullName: trimmedName,
        mobile: trimmedMobile,
        vehicleType: form.vehicleType,
        vehicleNumber: normalizedVehicleNum,
      });
      if (res?.user) {
        setProfile(res.user);
        setForm({
          fullName: res.user.fullName || "",
          mobile: res.user.mobile || "",
          vehicleType: res.user.deliveryProfile?.vehicleType || "",
          vehicleNumber: res.user.deliveryProfile?.vehicleNumber || "",
        });
        dispatch(setUserData(res.user));
      }
      setSuccessMessage(res.message || "Delivery profile saved successfully.");
    } catch (error) {
      const info = getDeliveryErrorInfo(
        error,
        "Unable to update delivery profile."
      );
      setActionError(info.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <DeliveryLayout
      title="Partner Profile"
      subtitle="Manage your contact information, vehicle details, and availability"
      onRefresh={() => setRefreshKey((k) => k + 1)}
      refreshing={loading}
    >
      {loading && !profile ? (
        <div
          className="space-y-5"
          role="status"
          aria-label="Loading delivery profile"
        >
          <div className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white p-5" />
          <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white p-6" />
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs"
        >
          <h2 className="text-lg font-bold text-[#0F172A]">
            Could not load profile
          </h2>
          <p className="mt-2 text-sm text-[#64748B]">{loadError}</p>
          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="mt-5 cursor-pointer rounded-xl bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Try again
          </button>
        </div>
      ) : profile ? (
        <div className="space-y-6">
          <AvailabilityToggle
            isAvailable={Boolean(profile.deliveryProfile?.isAvailable)}
            saving={toggling}
            onToggle={handleToggleAvailability}
          />

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Account &amp; Vehicle Details
                </h2>
                <p className="text-xs text-[#64748B]">
                  Customers see your name, mobile, and vehicle type once you
                  claim an order.
                </p>
              </div>

              <span className="rounded-full bg-[#F1F5F9] px-3 py-1 text-xs font-bold text-[#14532D]">
                Role: Delivery Partner
              </span>
            </div>

            {successMessage ? (
              <div
                role="status"
                className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-[#14532D]"
              >
                {successMessage}
              </div>
            ) : null}

            {actionError ? (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[#EF4444]"
              >
                {actionError}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="grid gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="delivery-email"
                  className="mb-1.5 block text-sm font-semibold text-[#0F172A]"
                >
                  Email Address
                </label>
                <input
                  id="delivery-email"
                  type="email"
                  value={profile.email || ""}
                  disabled
                  readOnly
                  className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#64748B]"
                />
              </div>

              <div>
                <label
                  htmlFor="delivery-fullname"
                  className="mb-1.5 block text-sm font-semibold text-[#0F172A]"
                >
                  Full Name
                </label>
                <input
                  id="delivery-fullname"
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, fullName: e.target.value }))
                  }
                  placeholder="Enter your full name"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#14532D]"
                />
              </div>

              <div>
                <label
                  htmlFor="delivery-mobile"
                  className="mb-1.5 block text-sm font-semibold text-[#0F172A]"
                >
                  Mobile Number
                </label>
                <input
                  id="delivery-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  value={form.mobile}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, mobile: e.target.value }))
                  }
                  placeholder="10-digit mobile number"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#14532D]"
                />
              </div>

              <div>
                <label
                  htmlFor="delivery-vehicle-type"
                  className="mb-1.5 block text-sm font-semibold text-[#0F172A]"
                >
                  Vehicle Type
                </label>
                <select
                  id="delivery-vehicle-type"
                  value={form.vehicleType}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      vehicleType: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none focus:border-[#14532D]"
                >
                  {VEHICLE_OPTIONS.map((opt) => (
                    <option key={opt.value || "empty"} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="delivery-vehicle-number"
                  className="mb-1.5 block text-sm font-semibold text-[#0F172A]"
                >
                  Vehicle Registration Number
                </label>
                <input
                  id="delivery-vehicle-number"
                  type="text"
                  maxLength={20}
                  value={form.vehicleNumber}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      vehicleNumber: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="e.g. MH27 AB 1234"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm uppercase text-[#0F172A] outline-none focus:border-[#14532D]"
                />
              </div>

              <div className="flex justify-end sm:col-span-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#14532D] px-6 py-2.5 text-sm font-bold text-white transition hover:bg-[#166534] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? (
                    <>
                      <ClipLoader size={15} color="#FFFFFF" />
                      <span>Saving Profile...</span>
                    </>
                  ) : (
                    "Save Changes"
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </DeliveryLayout>
  );
}

export default DeliveryProfile;
