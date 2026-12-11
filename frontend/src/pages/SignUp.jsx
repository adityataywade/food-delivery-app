import { useEffect, useState } from "react";
import { FaRegEye, FaRegEyeSlash } from "react-icons/fa";
import { FcGoogle } from "react-icons/fc";
import { useNavigate } from "react-router-dom";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { ClipLoader } from "react-spinners";
import { useDispatch, useSelector } from "react-redux";
import apiClient from "../api/client";
import { auth } from "../../firebase";
import { setUserData } from "../redux/userSlice";
import { fetchCart } from "../redux/cartSlice";

const MOBILE_REGEX = /^\d{10}$/;

const SignUp = () => {
  const primaryColor = "#ff4d2d";
  const bgColor = "#fff9f6";
  const borderColor = "#ddd";

  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mobile, setMobile] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();
  const dispatch = useDispatch();
  const userData = useSelector((state) => state.user.userData);

  useEffect(() => {
    if (userData) {
      navigate("/", { replace: true });
    }
  }, [userData, navigate]);

  const handleSignUp = async (event) => {
    event.preventDefault();
    setErrorMessage("");

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedMobile = mobile.trim();

    if (!trimmedName || !trimmedEmail || !password || !trimmedMobile) {
      setErrorMessage("Please fill in all fields");
      return;
    }
    if (trimmedName.length < 2) {
      setErrorMessage("Full name must be at least 2 characters");
      return;
    }
    if (password.length < 6) {
      setErrorMessage("Password must be at least 6 characters");
      return;
    }
    if (!MOBILE_REGEX.test(trimmedMobile)) {
      setErrorMessage("Mobile number must be exactly 10 digits");
      return;
    }

    setLoading(true);
    try {
      const result = await apiClient.post("/api/auth/signup", {
        fullName: trimmedName,
        email: trimmedEmail,
        password,
        mobile: trimmedMobile,
      });
      dispatch(setUserData(result.data));
      dispatch(fetchCart());
      navigate("/", { replace: true });
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
          "Unable to create your account. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    setErrorMessage("");
    const trimmedMobile = mobile.trim();
    if (trimmedMobile && !MOBILE_REGEX.test(trimmedMobile)) {
      setErrorMessage("Mobile number must be exactly 10 digits");
      return;
    }

    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const idToken = await result.user.getIdToken();
      const { data } = await apiClient.post("/api/auth/google-auth", {
        idToken,
        ...(trimmedMobile ? { mobile: trimmedMobile } : {}),
      });
      dispatch(setUserData(data));
      dispatch(fetchCart());
      navigate("/", { replace: true });
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
          "Unable to sign up with Google. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="flex min-h-screen w-full items-center justify-center p-4"
      style={{ backgroundColor: bgColor }}
    >
      <div
        className="w-full max-w-md rounded-xl border bg-white p-8 shadow-lg"
        style={{ borderColor }}
      >
        <h1 className="mb-2 text-3xl font-bold" style={{ color: primaryColor }}>
          Zomato
        </h1>
        <p className="mb-8 text-gray-600">
          Create your customer account to get started with delicious food deliveries
        </p>

        {errorMessage && (
          <p className="mb-4 text-sm text-red-600" role="alert">
            {errorMessage}
          </p>
        )}

        <form onSubmit={handleSignUp}>
          <div className="mb-4">
            <label htmlFor="fullName" className="mb-1 block font-medium text-gray-700">
              Full Name
            </label>
            <input
              id="fullName"
              type="text"
              value={fullName}
              autoComplete="name"
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Enter Your Full Name"
              className="w-full rounded-lg border px-3 py-2 focus:border-orange-500 focus:outline-none"
              required
            />
          </div>

          <div className="mb-4">
            <label htmlFor="email" className="mb-1 block font-medium text-gray-700">
              E-mail
            </label>
            <input
              id="email"
              type="email"
              value={email}
              autoComplete="email"
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter Your Email"
              className="w-full rounded-lg border px-3 py-2 focus:border-orange-500 focus:outline-none"
              required
            />
          </div>

          <div className="mb-4">
            <label htmlFor="mobile" className="mb-1 block font-medium text-gray-700">
              Mobile Number
            </label>
            <input
              id="mobile"
              type="tel"
              value={mobile}
              inputMode="numeric"
              maxLength={10}
              autoComplete="tel"
              onChange={(e) => setMobile(e.target.value)}
              placeholder="Enter 10-digit Mobile Number"
              className="w-full rounded-lg border px-3 py-2 focus:border-orange-500 focus:outline-none"
              required
            />
          </div>

          <div className="mb-6">
            <label htmlFor="password" className="mb-1 block font-medium text-gray-700">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                autoComplete="new-password"
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter Password (min 6 characters)"
                className="w-full rounded-lg border px-3 py-2 pr-10 focus:border-orange-500 focus:outline-none"
                required
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3 top-2.5 cursor-pointer text-gray-500"
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {!showPassword ? <FaRegEye /> : <FaRegEyeSlash />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 py-2 font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-60"
            style={{ backgroundColor: primaryColor, color: "white" }}
            disabled={loading}
          >
            {loading ? <ClipLoader size={20} color="white" /> : "Sign Up"}
          </button>
        </form>

        <button
          type="button"
          className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-gray-400 px-4 py-2 font-bold transition duration-200 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
          onClick={handleGoogleAuth}
          disabled={loading}
        >
          <FcGoogle size={24} />
          <span>Sign up with Google</span>
        </button>

        <p className="mt-4 text-center text-sm text-gray-600">
          Already have an account?{" "}
          <button
            type="button"
            className="cursor-pointer font-semibold text-[#ff4d2d] underline"
            onClick={() => navigate("/signin")}
          >
            Sign In
          </button>
        </p>
      </div>
    </div>
  );
};

export default SignUp;
