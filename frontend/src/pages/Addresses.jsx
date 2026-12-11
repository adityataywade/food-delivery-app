import { useSelector } from "react-redux";
import { Link, Navigate } from "react-router-dom";
import { FiArrowLeft } from "react-icons/fi";
import AddressManager from "../components/AddressManager";
import Navbar from "../components/Navbar";

function Addresses() {
  const { userData, authLoading } = useSelector((state) => state.user);

  if (!authLoading && !userData) {
    return <Navigate to="/signin" replace />;
  }

  return (
    <div className="min-h-screen bg-[#fffaf7] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <Link
          to="/profile"
          className="mb-6 inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-[#e23d28] transition hover:bg-orange-50"
        >
          <FiArrowLeft aria-hidden="true" />
          Back to profile
        </Link>

        <AddressManager
          defaultName={userData?.fullName || ""}
          defaultMobile={userData?.mobile || ""}
        />
      </main>
    </div>
  );
}

export default Addresses;
