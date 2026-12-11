import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Navigate } from "react-router-dom";
import { ClipLoader } from "react-spinners";
import apiClient from "../api/client";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import { setUserData } from "../redux/userSlice";

const MOBILE_REGEX = /^\d{10}$/;

function Profile() {
  const dispatch = useDispatch();
  const { userData, authLoading } = useSelector((state) => state.user);

  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [profile, setProfile] = useState(null);
  const [loadedForId, setLoadedForId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const userId = userData?._id;
  const loadingProfile = Boolean(userId) && loadedForId !== userId;

  useEffect(() => {
    if (!userId) {
      return;
    }

    let cancelled = false;
    const loadProfile = async () => {
      try {
        const { data } = await apiClient.get("/api/user/profile");
        if (!cancelled && data?.user) {
          setProfile(data.user);
          setFullName(data.user.fullName || "");
          setMobile(data.user.mobile || "");
          setErrorMessage("");
        }
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(
            error.response?.data?.message || "Unable to load your profile."
          );
        }
      } finally {
        if (!cancelled) {
          setLoadedForId(userId);
        }
      }
    };

    loadProfile();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!authLoading && !userData) {
    return <Navigate to="/signin" replace />;
  }

  const handleSave = async (event) => {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const trimmedName = fullName.trim();
    const trimmedMobile = mobile.trim();

    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setErrorMessage("Full name must be between 2 and 80 characters");
      return;
    }
    if (!MOBILE_REGEX.test(trimmedMobile)) {
      setErrorMessage("Mobile number must be exactly 10 digits");
      return;
    }

    setSaving(true);
    try {
      const { data } = await apiClient.patch("/api/user/profile", {
        fullName: trimmedName,
        mobile: trimmedMobile,
      });
      if (data?.user) {
        setProfile(data.user);
        setFullName(data.user.fullName || "");
        setMobile(data.user.mobile || "");
        dispatch(setUserData(data.user));
      }
      setSuccessMessage(data?.message || "Profile updated successfully");
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Unable to update profile."
      );
    } finally {
      setSaving(false);
    }
  };

  const displayUser = profile || userData;

  return (
    <div className="min-h-screen bg-[#fffaf7] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-2xl space-y-6 px-4 py-10 sm:px-6">
        <section className="rounded-3xl border border-orange-100 bg-white p-6 shadow-sm sm:p-8">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#e23d28]">
            Account settings
          </p>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-stone-900 sm:text-3xl">
            My Profile
          </h1>

          {authLoading || loadingProfile ? (
            <div className="py-12 text-center" role="status">
              <ClipLoader size={28} color="#e23d28" />
              <p className="mt-3 text-sm text-stone-500">Loading profile...</p>
            </div>
          ) : (
            <form onSubmit={handleSave} className="mt-6 space-y-5">
              {errorMessage && (
                <p
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                  role="alert"
                >
                  {errorMessage}
                </p>
              )}

              {successMessage && (
                <p
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
                  role="status"
                >
                  {successMessage}
                </p>
              )}

              <div>
                <label
                  htmlFor="profile-email"
                  className="mb-1 block text-sm font-medium text-stone-700"
                >
                  Email Address
                </label>
                <input
                  id="profile-email"
                  type="email"
                  value={displayUser?.email || ""}
                  disabled
                  className="w-full cursor-not-allowed rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm text-stone-500"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="profile-role"
                    className="mb-1 block text-sm font-medium text-stone-700"
                  >
                    Account Role
                  </label>
                  <input
                    id="profile-role"
                    type="text"
                    value={displayUser?.role || "user"}
                    disabled
                    className="w-full cursor-not-allowed rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm capitalize text-stone-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="profile-provider"
                    className="mb-1 block text-sm font-medium text-stone-700"
                  >
                    Sign-in Method
                  </label>
                  <input
                    id="profile-provider"
                    type="text"
                    value={displayUser?.authProvider || "local"}
                    disabled
                    className="w-full cursor-not-allowed rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm capitalize text-stone-500"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-fullname"
                  className="mb-1 block text-sm font-medium text-stone-700"
                >
                  Full Name
                </label>
                <input
                  id="profile-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm outline-none transition focus:border-[#e23d28] focus:ring-1 focus:ring-[#e23d28]"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-mobile"
                  className="mb-1 block text-sm font-medium text-stone-700"
                >
                  Mobile Number
                </label>
                <input
                  id="profile-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="Enter 10-digit mobile number"
                  required
                  className="w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm outline-none transition focus:border-[#e23d28] focus:ring-1 focus:ring-[#e23d28]"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c83120] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? <ClipLoader size={18} color="white" /> : "Save Changes"}
              </button>
            </form>
          )}
        </section>

        {userData && (
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-orange-100 bg-white p-6 shadow-sm">
            <div>
              <h2 className="text-lg font-bold text-stone-900">
                Delivery Addresses
              </h2>
              <p className="mt-1 text-sm text-stone-500">
                Manage your saved Home, Work, and default delivery addresses.
              </p>
            </div>
            <Link
              to="/addresses"
              className="rounded-full bg-[#fff4ee] px-5 py-2.5 text-sm font-semibold text-[#e23d28] transition hover:bg-orange-100"
            >
              Manage Saved Addresses
            </Link>
          </section>
        )}
      </main>
    </div>
  );
}

export default Profile;
