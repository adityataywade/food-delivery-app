import { useCallback, useEffect, useState } from "react";
import { FiCheck, FiEdit2, FiMapPin, FiPlus, FiTrash2 } from "react-icons/fi";
import { ClipLoader } from "react-spinners";
import {
  createUserAddress,
  deleteUserAddress,
  fetchUserAddresses,
  setDefaultUserAddress,
  updateUserAddress,
} from "../api/addressApi";
import ConfirmDialog from "./ConfirmDialog";

const EMPTY_FORM = {
  label: "Home",
  fullName: "",
  mobile: "",
  houseNumber: "",
  street: "",
  landmark: "",
  area: "",
  city: "",
  state: "",
  pincode: "",
  isDefault: false,
};

const MOBILE_REGEX = /^\d{10}$/;
const PINCODE_REGEX = /^[1-9]\d{5}$/;

function validateAddressForm(form) {
  if (form.fullName.trim().length < 2) {
    return "Full name must be at least 2 characters";
  }
  if (!MOBILE_REGEX.test(form.mobile.trim())) {
    return "Mobile number must be exactly 10 digits";
  }
  if (!form.houseNumber.trim()) {
    return "House / Flat number is required";
  }
  if (form.street.trim().length < 2) {
    return "Street / Road is required";
  }
  if (form.area.trim().length < 2) {
    return "Area / Locality is required";
  }
  if (form.city.trim().length < 2) {
    return "City is required";
  }
  if (form.state.trim().length < 2) {
    return "State is required";
  }
  if (!PINCODE_REGEX.test(form.pincode.trim())) {
    return "PIN code must be a valid 6-digit Indian PIN code";
  }
  return "";
}

function AddressManager({ defaultName = "", defaultMobile = "" }) {
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [pendingDefaultId, setPendingDefaultId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadAddresses = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const list = await fetchUserAddresses();
      setAddresses(list);
    } catch (error) {
      setLoadError(
        error.response?.data?.message ||
          error.message ||
          "Unable to load saved addresses."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadInitial = async () => {
      try {
        const list = await fetchUserAddresses();
        if (!cancelled) {
          setAddresses(list);
          setLoadError("");
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error.response?.data?.message ||
              error.message ||
              "Unable to load saved addresses."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  const openAddForm = () => {
    setEditingId(null);
    setActionError("");
    setSuccessMessage("");
    setForm({
      ...EMPTY_FORM,
      fullName: defaultName,
      mobile: defaultMobile,
      isDefault: addresses.length === 0,
    });
    setShowForm(true);
  };

  const openEditForm = (addr) => {
    setEditingId(addr._id);
    setActionError("");
    setSuccessMessage("");
    setForm({
      label: addr.label || "Home",
      fullName: addr.fullName || "",
      mobile: addr.mobile || "",
      houseNumber: addr.houseNumber || "",
      street: addr.street || "",
      landmark: addr.landmark || "",
      area: addr.area || "",
      city: addr.city || "",
      state: addr.state || "",
      pincode: addr.pincode || "",
      isDefault: Boolean(addr.isDefault),
    });
    setShowForm(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setActionError("");
    setSuccessMessage("");

    const validationError = validateAddressForm(form);
    if (validationError) {
      setActionError(validationError);
      return;
    }

    const payload = {
      label: form.label,
      fullName: form.fullName.trim(),
      mobile: form.mobile.trim(),
      houseNumber: form.houseNumber.trim(),
      street: form.street.trim(),
      landmark: form.landmark.trim(),
      area: form.area.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      pincode: form.pincode.trim(),
      isDefault: Boolean(form.isDefault),
    };

    setSaving(true);
    try {
      const res = editingId
        ? await updateUserAddress(editingId, payload)
        : await createUserAddress(payload);
      setAddresses(Array.isArray(res.addresses) ? res.addresses : []);
      setSuccessMessage(
        res.message ||
          (editingId
            ? "Address updated successfully"
            : "Address added successfully")
      );
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
    } catch (error) {
      setActionError(
        error.response?.data?.message ||
          error.message ||
          "Unable to save address."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (addressId) => {
    setActionError("");
    setSuccessMessage("");
    setPendingDefaultId(addressId);
    try {
      const res = await setDefaultUserAddress(addressId);
      setAddresses(Array.isArray(res.addresses) ? res.addresses : []);
      setSuccessMessage(res.message || "Default address updated");
    } catch (error) {
      setActionError(
        error.response?.data?.message ||
          error.message ||
          "Unable to update default address."
      );
    } finally {
      setPendingDefaultId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?._id) return;
    setActionError("");
    setSuccessMessage("");
    setDeleting(true);
    try {
      const res = await deleteUserAddress(deleteTarget._id);
      setAddresses(Array.isArray(res.addresses) ? res.addresses : []);
      setSuccessMessage(res.message || "Address deleted successfully");
      setDeleteTarget(null);
    } catch (error) {
      setActionError(
        error.response?.data?.message ||
          error.message ||
          "Unable to delete address."
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="rounded-3xl border border-orange-100 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#e23d28]">
            Delivery locations
          </p>
          <h2 className="mt-1 text-2xl font-black tracking-tight text-stone-900">
            Saved Addresses
          </h2>
        </div>

        {!showForm && (
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#e23d28] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#c83120]"
          >
            <FiPlus />
            Add New Address
          </button>
        )}
      </div>

      {actionError && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {actionError}
        </p>
      )}

      {successMessage && (
        <p
          role="status"
          className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {successMessage}
        </p>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-6 space-y-4 rounded-2xl border border-orange-100 bg-[#fffaf7] p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-stone-900">
              {editingId ? "Edit Address" : "Add Delivery Address"}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
                setActionError("");
              }}
              className="cursor-pointer text-sm font-semibold text-stone-500 hover:text-stone-800"
            >
              Cancel
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {["Home", "Work", "Other"].map((labelOption) => (
              <button
                key={labelOption}
                type="button"
                aria-pressed={form.label === labelOption}
                onClick={() => setForm((prev) => ({ ...prev, label: labelOption }))}
                className={`cursor-pointer rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
                  form.label === labelOption
                    ? "border-[#e23d28] bg-[#fff0e8] text-[#c83120]"
                    : "border-stone-200 bg-white text-stone-700"
                }`}
              >
                {labelOption}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="addr-fullname"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                Recipient Full Name
              </label>
              <input
                id="addr-fullname"
                type="text"
                value={form.fullName}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, fullName: e.target.value }))
                }
                required
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
              />
            </div>

            <div>
              <label
                htmlFor="addr-mobile"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                Mobile Number (10 digits)
              </label>
              <input
                id="addr-mobile"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={form.mobile}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, mobile: e.target.value }))
                }
                required
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
              />
            </div>

            <div>
              <label
                htmlFor="addr-house"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                House / Flat / Building No.
              </label>
              <input
                id="addr-house"
                type="text"
                value={form.houseNumber}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, houseNumber: e.target.value }))
                }
                required
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
              />
            </div>

            <div>
              <label
                htmlFor="addr-street"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                Street / Road
              </label>
              <input
                id="addr-street"
                type="text"
                value={form.street}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, street: e.target.value }))
                }
                required
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
              />
            </div>

            <div>
              <label
                htmlFor="addr-area"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                Area / Locality
              </label>
              <input
                id="addr-area"
                type="text"
                value={form.area}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, area: e.target.value }))
                }
                required
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
              />
            </div>

            <div>
              <label
                htmlFor="addr-landmark"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                Landmark (Optional)
              </label>
              <input
                id="addr-landmark"
                type="text"
                value={form.landmark}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, landmark: e.target.value }))
                }
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
              />
            </div>

            <div>
              <label
                htmlFor="addr-city"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                City
              </label>
              <input
                id="addr-city"
                type="text"
                value={form.city}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, city: e.target.value }))
                }
                required
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
              />
            </div>

            <div>
              <label
                htmlFor="addr-state"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                State
              </label>
              <input
                id="addr-state"
                type="text"
                value={form.state}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, state: e.target.value }))
                }
                required
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
              />
            </div>

            <div>
              <label
                htmlFor="addr-pincode"
                className="mb-1 block text-xs font-semibold text-stone-700"
              >
                PIN Code (6 digits)
              </label>
              <input
                id="addr-pincode"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={form.pincode}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, pincode: e.target.value }))
                }
                required
                className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#e23d28]"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-stone-700">
                <input
                  type="checkbox"
                  checked={form.isDefault}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, isDefault: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#e23d28]"
                />
                Set as default delivery address
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full bg-[#e23d28] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c83120] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? (
              <ClipLoader size={16} color="white" />
            ) : editingId ? (
              "Update Address"
            ) : (
              "Save Address"
            )}
          </button>
        </form>
      )}

      <div className="mt-6">
        {loading ? (
          <div className="py-10 text-center" role="status">
            <ClipLoader size={26} color="#e23d28" />
            <p className="mt-2 text-sm text-stone-500">Loading addresses...</p>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 p-5 text-center"
          >
            <p className="text-sm text-red-700">{loadError}</p>
            <button
              type="button"
              onClick={loadAddresses}
              className="mt-3 cursor-pointer rounded-full bg-[#e23d28] px-4 py-2 text-xs font-semibold text-white"
            >
              Retry
            </button>
          </div>
        ) : addresses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-orange-200 bg-[#fffaf7] px-6 py-10 text-center">
            <FiMapPin className="mx-auto text-2xl text-[#e23d28]" />
            <h3 className="mt-3 text-base font-bold text-stone-800">
              No saved addresses yet
            </h3>
            <p className="mt-1 text-sm text-stone-500">
              Add your home or work address for faster deliveries.
            </p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {addresses.map((addr) => (
              <li
                key={addr._id}
                className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                  addr.isDefault
                    ? "border-[#e23d28] bg-[#fffaf7]"
                    : "border-orange-100 bg-white"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-stone-800">
                      {addr.label}
                    </span>
                    {addr.isDefault && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                        <FiCheck size={12} />
                        Default
                      </span>
                    )}
                  </div>

                  <p className="mt-3 font-bold text-stone-900">{addr.fullName}</p>
                  <p className="mt-1 text-sm leading-6 text-stone-600">
                    {addr.houseNumber}, {addr.street}
                    {addr.landmark ? `, ${addr.landmark}` : ""}, {addr.area},{" "}
                    {addr.city}, {addr.state} - {addr.pincode}
                  </p>
                  <p className="mt-1 text-xs font-medium text-stone-500">
                    Mobile: {addr.mobile}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-orange-100 pt-3 text-xs font-semibold">
                  {!addr.isDefault && (
                    <button
                      type="button"
                      disabled={pendingDefaultId === addr._id}
                      onClick={() => handleSetDefault(addr._id)}
                      className="cursor-pointer text-[#e23d28] hover:underline disabled:opacity-50"
                    >
                      {pendingDefaultId === addr._id
                        ? "Updating..."
                        : "Set as Default"}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openEditForm(addr)}
                    className="inline-flex cursor-pointer items-center gap-1 text-stone-700 hover:text-[#e23d28]"
                  >
                    <FiEdit2 size={13} />
                    Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(addr)}
                    className="inline-flex cursor-pointer items-center gap-1 text-rose-700 hover:underline"
                  >
                    <FiTrash2 size={13} />
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete saved address"
        message={
          deleteTarget
            ? `Are you sure you want to delete your "${deleteTarget.label}" address (${deleteTarget.houseNumber}, ${deleteTarget.area})?`
            : ""
        }
        confirmLabel="Delete Address"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </section>
  );
}

export default AddressManager;
