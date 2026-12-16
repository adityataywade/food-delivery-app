import { useSelector } from "react-redux";
import { Link, Navigate, Outlet } from "react-router-dom";
import { ClipLoader } from "react-spinners";
import Navbar from "./Navbar";

function DeliveryRoute() {
  const { userData, authLoading } = useSelector((state) => state.user);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
        <Navbar />
        <div className="py-24 text-center" role="status">
          <ClipLoader size={28} color="#14532D" />
          <p className="mt-3 text-sm font-medium text-[#64748B]">
            Checking delivery partner permissions...
          </p>
        </div>
      </div>
    );
  }

  if (!userData) {
    return <Navigate to="/signin" replace />;
  }

  if (userData.role !== "deliveryPerson") {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
        <Navbar />
        <main className="mx-auto max-w-xl px-4 py-16 text-center">
          <section
            role="alert"
            className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm"
          >
            <p className="text-xs font-bold uppercase tracking-widest text-[#EF4444]">
              403 · Access Denied
            </p>
            <h1 className="mt-2 text-2xl font-black text-[#0F172A]">
              Delivery Partner Access Required
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#64748B]">
              This workspace is restricted to provisioned CraveCart delivery
              partner accounts.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                to="/"
                className="inline-block rounded-xl bg-[#14532D] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166534]"
              >
                Back to home
              </Link>
              {userData.role === "owner" ? (
                <Link
                  to="/owner"
                  className="inline-block rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] transition hover:bg-slate-50"
                >
                  Open Owner Portal
                </Link>
              ) : null}
            </div>
          </section>
        </main>
      </div>
    );
  }

  return <Outlet />;
}

export default DeliveryRoute;
