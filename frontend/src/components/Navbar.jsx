import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import {
  FiChevronDown,
  FiGrid,
  FiLogOut,
  FiMapPin,
  FiMenu,
  FiPackage,
  FiShoppingBag,
  FiStar,
  FiTruck,
  FiUser,
  FiX,
} from "react-icons/fi";
import apiClient from "../api/client";
import { selectCartCount } from "../redux/cartSlice";
import { resetCartOnLogout } from "../redux/cartSlice";
import { clearUserData } from "../redux/userSlice";
import { disconnectSocket } from "../socket/socketClient";

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const dropdownRef = useRef(null);

  const dispatch = useDispatch();
  const navigate = useNavigate();
  const cartCount = useSelector(selectCartCount);
  const userData = useSelector((state) => state.user.userData);

  const profileName =
    userData?.fullName || userData?.user?.fullName || userData?.name || "Sign in";

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setProfileMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await apiClient.get("/api/auth/signout");
    } catch {
      // Clear local auth state even if the cookie was already expired/cleared
    } finally {
      disconnectSocket();
      dispatch(clearUserData());
      dispatch(resetCartOnLogout());
      setProfileMenuOpen(false);
      setMenuOpen(false);
      setSigningOut(false);
      navigate("/", { replace: true });
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-orange-100 bg-white/95 backdrop-blur">
      <nav className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="shrink-0 text-2xl font-black tracking-tight text-[#e23d28] sm:text-3xl"
          aria-label="CraveCart home"
        >
          CraveCart
        </Link>

        <div
          className="hidden min-w-0 items-center gap-2 rounded-xl border border-orange-100 px-3 py-2 text-left sm:flex"
          aria-label="Delivery coverage"
        >
          <FiMapPin className="shrink-0 text-xl text-[#e23d28]" />
          <span className="min-w-0">
            <span className="block text-xs text-stone-500">Delivering across</span>
            <span className="block truncate text-sm font-semibold text-stone-800">
              Local Kitchens
            </span>
          </span>
        </div>

        <div className="hidden items-center gap-3 sm:flex">
          {userData?.role === "owner" && (
            <Link
              to="/owner"
              className="flex items-center gap-1.5 rounded-full bg-[#fff4ee] px-3.5 py-2 text-xs font-bold text-[#e23d28] transition hover:bg-orange-100"
            >
              <FiGrid size={14} />
              Owner Portal
            </Link>
          )}
          {userData?.role === "deliveryPerson" && (
            <Link
              to="/delivery"
              className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-2 text-xs font-bold text-[#14532D] transition hover:bg-emerald-100"
            >
              <FiTruck size={14} />
              Delivery Portal
            </Link>
          )}
          {userData ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                onClick={() => setProfileMenuOpen((open) => !open)}
                className="flex max-w-52 cursor-pointer items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-orange-50"
              >
                <FiUser className="shrink-0 text-lg text-[#e23d28]" />
                <span className="truncate">{profileName}</span>
                <FiChevronDown
                  className={`shrink-0 text-stone-500 transition ${
                    profileMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  aria-label="User profile menu"
                  className="absolute right-0 mt-2 w-56 rounded-2xl border border-orange-100 bg-white p-2 shadow-xl shadow-stone-900/10"
                >
                  <div className="border-b border-orange-100 px-3 py-2">
                    <p className="truncate text-sm font-semibold text-stone-900">
                      {profileName}
                    </p>
                    {userData.email && (
                      <p className="truncate text-xs text-stone-500">
                        {userData.email}
                      </p>
                    )}
                  </div>

                  <Link
                    to="/profile"
                    role="menuitem"
                    onClick={() => setProfileMenuOpen(false)}
                    className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-orange-50"
                  >
                    <FiUser className="text-[#e23d28]" />
                    My Profile
                  </Link>

                  <Link
                    to="/addresses"
                    role="menuitem"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-orange-50"
                  >
                    <FiMapPin className="text-[#e23d28]" />
                    Saved Addresses
                  </Link>

                  <Link
                    to="/orders"
                    role="menuitem"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-orange-50"
                  >
                    <FiPackage className="text-[#e23d28]" />
                    My Orders
                  </Link>

                  {userData.role === "user" && (
                    <Link
                      to="/reviews"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-orange-50"
                    >
                      <FiStar className="text-[#e23d28]" />
                      My Reviews
                    </Link>
                  )}

                  {userData.role === "owner" && (
                    <Link
                      to="/owner"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-[#e23d28] transition hover:bg-orange-50"
                    >
                      <FiGrid />
                      Owner Portal
                    </Link>
                  )}

                  {userData.role === "deliveryPerson" && (
                    <Link
                      to="/delivery"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-[#14532D] transition hover:bg-emerald-50"
                    >
                      <FiTruck />
                      Delivery Portal
                    </Link>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    disabled={signingOut}
                    onClick={handleSignOut}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-rose-700 transition hover:bg-rose-50 disabled:opacity-60"
                  >
                    <FiLogOut />
                    {signingOut ? "Signing out..." : "Sign out"}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link
              to="/signin"
              className="flex max-w-44 items-center gap-2 rounded-full px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-orange-50"
            >
              <FiUser className="shrink-0 text-lg text-[#e23d28]" />
              <span className="truncate">Sign in</span>
            </Link>
          )}

          <button
            type="button"
            aria-label="Shopping cart"
            onClick={() => navigate("/cart")}
            className="relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-[#fff4ee] text-[#e23d28] transition hover:bg-orange-100"
          >
            <FiShoppingBag className="text-lg" />
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#e23d28] px-1 text-[10px] font-bold text-white">
              {cartCount}
            </span>
          </button>
        </div>

        <button
          type="button"
          className="flex h-10 w-10 items-center justify-center rounded-full text-stone-700 hover:bg-orange-50 sm:hidden"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <FiX size={21} /> : <FiMenu size={21} />}
        </button>
      </nav>

      {menuOpen && (
        <div className="border-t border-orange-100 bg-white px-4 py-4 sm:hidden">
          <p className="mb-3 flex items-center gap-2 text-sm text-stone-600">
            <FiMapPin className="text-[#e23d28]" />
            Delivering across{" "}
            <span className="font-semibold text-stone-800">Local Kitchens</span>
          </p>
          <div className="flex items-center justify-between gap-2">
            {userData ? (
              <div className="flex items-center gap-3">
                <Link
                  to="/profile"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 py-2 text-sm font-medium text-stone-700"
                >
                  <FiUser className="text-[#e23d28]" />
                  {profileName}
                </Link>
                <Link
                  to="/orders"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-1 py-2 text-xs font-semibold text-stone-700"
                >
                  <FiPackage className="text-[#e23d28]" />
                  Orders
                </Link>
                {userData.role === "user" && (
                  <Link
                    to="/reviews"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-1 py-2 text-xs font-semibold text-stone-700"
                  >
                    <FiStar className="text-[#e23d28]" />
                    Reviews
                  </Link>
                )}
                {userData.role === "owner" && (
                  <Link
                    to="/owner"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-1 py-2 text-xs font-bold text-[#e23d28]"
                  >
                    <FiGrid />
                    Owner
                  </Link>
                )}
                {userData.role === "deliveryPerson" && (
                  <Link
                    to="/delivery"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-1 py-2 text-xs font-bold text-[#14532D]"
                  >
                    <FiTruck />
                    Delivery
                  </Link>
                )}
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={handleSignOut}
                  className="flex items-center gap-1 rounded-full border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700"
                >
                  <FiLogOut />
                  Sign out
                </button>
              </div>
            ) : (
              <Link
                to="/signin"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2 py-2 text-sm font-medium text-stone-700"
              >
                <FiUser className="text-[#e23d28]" />
                Sign in
              </Link>
            )}
            <button
              type="button"
              aria-label="Shopping cart"
              onClick={() => {
                setMenuOpen(false);
                navigate("/cart");
              }}
              className="flex cursor-pointer items-center gap-2 rounded-full bg-[#fff4ee] px-4 py-2 text-sm font-semibold text-[#e23d28]"
            >
              <FiShoppingBag />
              Cart ({cartCount})
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

export default Navbar;
