import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
  FiArrowLeft,
  FiCreditCard,
  FiDollarSign,
  FiMapPin,
  FiShield,
} from "react-icons/fi";
import { ClipLoader } from "react-spinners";
import { fetchUserAddresses } from "../api/addressApi";
import {
  fetchCheckoutSummary,
  reportRazorpayPaymentFailed,
  submitCheckoutOrder,
  verifyRazorpayPayment,
} from "../api/orderApi";
import ImageWithFallback from "../components/ImageWithFallback";
import Navbar from "../components/Navbar";
import { clearCart } from "../redux/cartSlice";
import { razorpayCheckoutBridge } from "../utils/loadRazorpay";
import { formatCurrency } from "../utils/orderFormatting";

function generateIdempotencyKey() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `chk-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function Checkout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { userData, authLoading } = useSelector((state) => state.user);

  const [summary, setSummary] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("cod");

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const [actionError, setActionError] = useState("");
  const [paymentStatusNote, setPaymentStatusNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef(generateIdempotencyKey());

  useEffect(() => {
    if (!userData?._id) return;
    const controller = new AbortController();

    const loadInitial = async () => {
      setLoading(true);
      setLoadError("");
      try {
        const [summaryData, addressList] = await Promise.all([
          fetchCheckoutSummary({ signal: controller.signal }),
          fetchUserAddresses(),
        ]);

        if (controller.signal.aborted) return;

        setSummary(summaryData);
        setAddresses(addressList);

        const defaultAddr =
          addressList.find((addr) => addr.isDefault) || addressList[0] || null;
        setSelectedAddressId(defaultAddr ? String(defaultAddr._id) : "");

        if (summaryData?.razorpayConfigured) {
          setPaymentMethod("razorpay");
        } else {
          setPaymentMethod("cod");
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        setLoadError(
          error.response?.data?.message ||
            error.message ||
            "Unable to load checkout details."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadInitial();
    return () => controller.abort();
  }, [userData?._id, retryCount]);

  if (!authLoading && !userData) {
    return <Navigate to="/signin" replace />;
  }

  const selectedAddress =
    addresses.find((addr) => String(addr._id) === selectedAddressId) || null;

  const handlePlaceOrder = async () => {
    if (submittingRef.current) return;
    setActionError("");
    setPaymentStatusNote("");

    if (!selectedAddressId) {
      setActionError("Please select or add a delivery address.");
      return;
    }

    if (paymentMethod === "cod" && !summary?.codEligible) {
      setActionError(
        `Cash on Delivery is unavailable for orders above ${formatCurrency(
          summary?.codMaxAmount
        )}.`
      );
      return;
    }

    if (paymentMethod === "razorpay" && !summary?.razorpayConfigured) {
      setActionError("Razorpay test payment is not configured on the server.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    try {
      const checkoutResult = await submitCheckoutOrder({
        addressId: selectedAddressId,
        paymentMethod,
        idempotencyKey: idempotencyKeyRef.current,
      });

      const createdOrder = checkoutResult.order;

      if (paymentMethod === "cod") {
        dispatch(clearCart());
        navigate(`/orders/${createdOrder._id}`, { replace: true });
        return;
      }

      // Razorpay online test-mode flow
      const rzpDetails = checkoutResult.razorpay;
      if (!rzpDetails?.orderId || !rzpDetails?.keyId) {
        throw new Error("Payment initialization details are incomplete.");
      }

      const scriptLoaded = await razorpayCheckoutBridge.loadScript();
      if (!scriptLoaded) {
        await reportRazorpayPaymentFailed(
          createdOrder._id,
          "Unable to load Razorpay Checkout script"
        ).catch(() => {});
        idempotencyKeyRef.current = generateIdempotencyKey();
        setActionError(
          "Unable to load Razorpay Checkout. Your cart is still saved; please try again."
        );
        submittingRef.current = false;
        setSubmitting(false);
        return;
      }

      setPaymentStatusNote("Complete your payment in the Razorpay window...");

      const rzp = razorpayCheckoutBridge.createInstance({
        key: rzpDetails.keyId,
        amount: rzpDetails.amount,
        currency: rzpDetails.currency || "INR",
        name: "CraveCart",
        description: `Order ${createdOrder.orderNumber}`,
        order_id: rzpDetails.orderId,
        prefill: {
          name: selectedAddress?.fullName || userData?.fullName || "",
          email: userData?.email || "",
          contact: selectedAddress?.mobile || userData?.mobile || "",
        },
        handler: async (paymentResponse) => {
          try {
            setPaymentStatusNote("Verifying payment...");
            await verifyRazorpayPayment(createdOrder._id, {
              razorpay_order_id: paymentResponse.razorpay_order_id,
              razorpay_payment_id: paymentResponse.razorpay_payment_id,
              razorpay_signature: paymentResponse.razorpay_signature,
            });
            dispatch(clearCart());
            navigate(`/orders/${createdOrder._id}`, { replace: true });
          } catch (verifyError) {
            idempotencyKeyRef.current = generateIdempotencyKey();
            setPaymentStatusNote("");
            setActionError(
              verifyError.response?.data?.message ||
                verifyError.message ||
                "Payment verification failed. Your cart remains saved."
            );
            submittingRef.current = false;
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: async () => {
            await reportRazorpayPaymentFailed(
              createdOrder._id,
              "Payment cancelled by user"
            ).catch(() => {});
            idempotencyKeyRef.current = generateIdempotencyKey();
            setPaymentStatusNote("");
            setActionError(
              "Payment was cancelled before completion. Your cart is still saved."
            );
            submittingRef.current = false;
            setSubmitting(false);
          },
        },
      });

      if (typeof rzp.on === "function") {
        rzp.on("payment.failed", async (failureEvent) => {
          const reason =
            failureEvent?.error?.description || "Payment failed in Razorpay";
          await reportRazorpayPaymentFailed(createdOrder._id, reason).catch(
            () => {}
          );
          idempotencyKeyRef.current = generateIdempotencyKey();
          setPaymentStatusNote("");
          setActionError(
            `${reason}. Your cart remains saved so you can retry.`
          );
          submittingRef.current = false;
          setSubmitting(false);
        });
      }

      rzp.open();
    } catch (error) {
      idempotencyKeyRef.current = generateIdempotencyKey();
      setPaymentStatusNote("");
      setActionError(
        error.response?.data?.message ||
          error.message ||
          "Checkout failed. Please try again."
      );
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fffaf7] text-stone-900">
      <Navbar />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <Link
          to="/cart"
          className="mb-6 inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-[#e23d28] transition hover:bg-orange-50"
        >
          <FiArrowLeft aria-hidden="true" />
          Back to cart
        </Link>

        <h1 className="mb-6 text-2xl font-black tracking-tight text-stone-900 sm:text-3xl">
          Checkout
        </h1>

        {authLoading || loading ? (
          <div
            className="rounded-3xl border border-orange-100 bg-white px-6 py-16 text-center"
            role="status"
          >
            <ClipLoader size={28} color="#e23d28" />
            <p className="mt-3 text-sm font-medium text-stone-500">
              Preparing your checkout summary...
            </p>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-3xl border border-red-200 bg-white px-6 py-12 text-center"
          >
            <h2 className="text-xl font-bold text-stone-900">
              Unable to proceed to checkout
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-stone-600">
              {loadError}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => setRetryCount((c) => c + 1)}
                className="cursor-pointer rounded-full bg-[#e23d28] px-5 py-2.5 text-sm font-semibold text-white"
              >
                Try again
              </button>
              <Link
                to="/cart"
                className="rounded-full border border-stone-200 px-5 py-2.5 text-sm font-semibold text-stone-700"
              >
                Return to cart
              </Link>
            </div>
          </div>
        ) : summary ? (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              {actionError && (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  {actionError}
                </div>
              )}

              {paymentStatusNote && (
                <div
                  role="status"
                  className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
                >
                  {paymentStatusNote}
                </div>
              )}

              {/* Delivery Address Selection */}
              <section className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-stone-900">
                    <FiMapPin className="text-[#e23d28]" />
                    Delivery Address
                  </h2>
                  <Link
                    to="/addresses"
                    className="text-sm font-semibold text-[#e23d28] hover:underline"
                  >
                    Manage addresses
                  </Link>
                </div>

                {addresses.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-orange-200 bg-[#fffaf7] p-6 text-center">
                    <p className="text-sm text-stone-600">
                      You don&apos;t have any saved delivery addresses yet.
                    </p>
                    <Link
                      to="/addresses"
                      className="mt-4 inline-block rounded-full bg-[#e23d28] px-5 py-2 text-sm font-semibold text-white"
                    >
                      Add a delivery address
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {addresses.map((addr) => {
                      const addrId = String(addr._id);
                      const selected = selectedAddressId === addrId;
                      return (
                        <label
                          key={addrId}
                          className={`block cursor-pointer rounded-xl border p-4 transition ${
                            selected
                              ? "border-[#e23d28] bg-[#fff4ee]"
                              : "border-stone-200 bg-white hover:border-orange-200"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 text-sm font-bold text-stone-900">
                              <input
                                type="radio"
                                name="deliveryAddress"
                                value={addrId}
                                checked={selected}
                                onChange={() => setSelectedAddressId(addrId)}
                                className="accent-[#e23d28]"
                              />
                              {addr.label}
                            </span>
                            {addr.isDefault && (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                                Default
                              </span>
                            )}
                          </div>
                          <p className="mt-2 text-sm font-semibold text-stone-800">
                            {addr.fullName}
                          </p>
                          <p className="mt-1 text-xs leading-5 text-stone-600">
                            {addr.houseNumber}, {addr.street}
                            {addr.landmark ? `, ${addr.landmark}` : ""}, {addr.area},{" "}
                            {addr.city}, {addr.state} - {addr.pincode}
                          </p>
                          <p className="mt-1 text-xs text-stone-500">
                            Mobile: {addr.mobile}
                          </p>
                        </label>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Review Items */}
              <section className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="text-lg font-bold text-stone-900">
                  Review Items · {summary.restaurant.name}
                </h2>
                <ul className="mt-4 divide-y divide-orange-100">
                  {summary.items.map((item) => (
                    <li
                      key={item.foodId}
                      className="flex items-center justify-between gap-4 py-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <ImageWithFallback
                          src={item.image}
                          alt={item.name}
                          className="h-12 w-12 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-stone-900">
                            {item.name}
                          </p>
                          <p className="text-xs text-stone-500">
                            {formatCurrency(item.unitPrice)} × {item.quantity}
                          </p>
                        </div>
                      </div>
                      <p className="shrink-0 text-sm font-bold text-stone-900">
                        {formatCurrency(item.lineTotal)}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Payment Method */}
              <section className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm sm:p-6">
                <h2 className="text-lg font-bold text-stone-900">
                  Payment Method
                </h2>

                <div className="mt-4 space-y-3">
                  <label
                    className={`flex items-start justify-between gap-4 rounded-xl border p-4 transition ${
                      !summary.razorpayConfigured
                        ? "cursor-not-allowed border-stone-200 bg-stone-50 opacity-60"
                        : paymentMethod === "razorpay"
                          ? "cursor-pointer border-[#e23d28] bg-[#fff4ee]"
                          : "cursor-pointer border-stone-200 bg-white hover:border-orange-200"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="razorpay"
                        disabled={!summary.razorpayConfigured}
                        checked={paymentMethod === "razorpay"}
                        onChange={() => setPaymentMethod("razorpay")}
                        className="mt-1 accent-[#e23d28]"
                      />
                      <div>
                        <p className="flex items-center gap-2 text-sm font-bold text-stone-900">
                          <FiCreditCard className="text-[#e23d28]" />
                          Razorpay Online Payment (Test Mode)
                        </p>
                        <p className="mt-1 text-xs text-stone-500">
                          {summary.razorpayConfigured
                            ? "Pay via test UPI, card, or netbanking with signature verification."
                            : "Razorpay test credentials are not configured on the server."}
                        </p>
                      </div>
                    </div>
                  </label>

                  <label
                    className={`flex items-start justify-between gap-4 rounded-xl border p-4 transition ${
                      !summary.codEligible
                        ? "cursor-not-allowed border-stone-200 bg-stone-50 opacity-60"
                        : paymentMethod === "cod"
                          ? "cursor-pointer border-[#e23d28] bg-[#fff4ee]"
                          : "cursor-pointer border-stone-200 bg-white hover:border-orange-200"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="cod"
                        disabled={!summary.codEligible}
                        checked={paymentMethod === "cod"}
                        onChange={() => setPaymentMethod("cod")}
                        className="mt-1 accent-[#e23d28]"
                      />
                      <div>
                        <p className="flex items-center gap-2 text-sm font-bold text-stone-900">
                          <FiDollarSign className="text-[#e23d28]" />
                          Cash on Delivery (COD)
                        </p>
                        <p className="mt-1 text-xs text-stone-500">
                          {summary.codEligible
                            ? "Pay cash when your order arrives at your doorstep."
                            : `Available only for orders up to ${formatCurrency(
                                summary.codMaxAmount
                              )}.`}
                        </p>
                      </div>
                    </div>
                  </label>
                </div>
              </section>
            </div>

            {/* Bill Summary */}
            <aside className="h-fit rounded-2xl border border-orange-100 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-bold text-stone-900">
                Bill Details
              </h2>

              <dl className="mt-4 space-y-3 border-b border-orange-100 pb-4 text-sm text-stone-600">
                <div className="flex justify-between">
                  <dt>Item Total</dt>
                  <dd className="font-semibold text-stone-900">
                    {formatCurrency(summary.bill.itemTotal)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt>Delivery Fee</dt>
                  <dd className="font-semibold text-stone-900">
                    {summary.bill.deliveryFee === 0
                      ? "FREE"
                      : formatCurrency(summary.bill.deliveryFee)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt>Platform Fee</dt>
                  <dd className="font-semibold text-stone-900">
                    {formatCurrency(summary.bill.platformFee)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt>Taxes &amp; GST</dt>
                  <dd className="font-semibold text-stone-900">
                    {formatCurrency(summary.bill.tax)}
                  </dd>
                </div>
                {summary.bill.discount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <dt>Discount</dt>
                    <dd>-{formatCurrency(summary.bill.discount)}</dd>
                  </div>
                )}
              </dl>

              <div className="mt-4 flex items-center justify-between text-base font-black text-stone-900">
                <span>To Pay</span>
                <span>{formatCurrency(summary.bill.grandTotal)}</span>
              </div>

              <button
                type="button"
                disabled={submitting || addresses.length === 0}
                onClick={handlePlaceOrder}
                className="mt-6 flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#e23d28] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#c83120] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <ClipLoader size={16} color="white" />
                    Processing...
                  </>
                ) : paymentMethod === "razorpay" ? (
                  `Pay ${formatCurrency(summary.bill.grandTotal)}`
                ) : (
                  `Place COD Order · ${formatCurrency(summary.bill.grandTotal)}`
                )}
              </button>

              <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-stone-500">
                <FiShield className="shrink-0 text-emerald-700" />
                Amounts verified securely on server
              </p>
            </aside>
          </div>
        ) : null}
      </main>
    </div>
  );
}

export default Checkout;
