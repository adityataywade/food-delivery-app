import { useSelector } from "react-redux";
import { Link, Navigate, Outlet } from "react-router-dom";
import { ClipLoader } from "react-spinners";
import Navbar from "./Navbar";

function OwnerRoute() {
  const { userData, authLoading } = useSelector((state) => state.user);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#fffaf7]">
        <Navbar />
        <div className="py-20 text-center" role="status">
          <ClipLoader size={28} color="#e23d28" />
          <p className="mt-3 text-sm text-stone-500">Checking permissions...</p>
        </div>
      </div>
    );
  }

  if (!userData) {
    return <Navigate to="/signin" replace />;
  }

  if (userData.role !== "owner") {
    return (
      <div className="min-h-screen bg-[#fffaf7] text-stone-900">
        <Navbar />
        <main className="mx-auto max-w-xl px-4 py-16 text-center">
          <section
            role="alert"
            className="rounded-3xl border border-rose-200 bg-white p-8 shadow-sm"
          >
            <p className="text-xs font-bold uppercase tracking-widest text-rose-700">
              403 · Access Denied
            </p>
            <h1 className="mt-2 text-2xl font-black text-stone-900">
              Restaurant Owner Access Required
            </h1>
            <p className="mt-3 text-sm leading-6 text-stone-600">
              This portal is restricted to provisioned restaurant owner accounts.
            </p>
            <Link
              to="/"
              className="mt-6 inline-block rounded-full bg-[#e23d28] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c83120]"
            >
              Back to home
            </Link>
          </section>
        </main>
      </div>
    );
  }

  return <Outlet />;
}

export default OwnerRoute;
