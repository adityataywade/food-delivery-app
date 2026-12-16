import { Suspense, lazy, useEffect } from "react";
import { useSelector } from "react-redux";
import { Route, Routes } from "react-router-dom";
import DeliveryRoute from "./components/DeliveryRoute";
import OwnerRoute from "./components/OwnerRoute";
import useGetCurrentUser from "./hooks/useGetCurrentUser";
import Home from "./pages/Home";
import { connectSocket, disconnectSocket } from "./socket/socketClient";

const SignUp = lazy(() => import("./pages/SignUp"));
const SignIn = lazy(() => import("./pages/SignIn"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const RestaurantDetails = lazy(() => import("./pages/RestaurantDetails"));
const Profile = lazy(() => import("./pages/Profile"));
const Cart = lazy(() => import("./pages/Cart"));
const Addresses = lazy(() => import("./pages/Addresses"));
const Checkout = lazy(() => import("./pages/Checkout"));
const Orders = lazy(() => import("./pages/Orders"));
const OrderDetails = lazy(() => import("./pages/OrderDetails"));
const MyReviews = lazy(() => import("./pages/MyReviews"));

const OwnerDashboard = lazy(() => import("./pages/owner/OwnerDashboard"));
const OwnerRestaurant = lazy(() => import("./pages/owner/OwnerRestaurant"));
const OwnerMenu = lazy(() => import("./pages/owner/OwnerMenu"));
const OwnerOrders = lazy(() => import("./pages/owner/OwnerOrders"));
const OwnerOrderDetails = lazy(() => import("./pages/owner/OwnerOrderDetails"));
const OwnerAnalytics = lazy(() => import("./pages/owner/OwnerAnalytics"));
const OwnerReviews = lazy(() => import("./pages/owner/OwnerReviews"));

const DeliveryDashboard = lazy(() => import("./pages/delivery/DeliveryDashboard"));
const AvailableDeliveries = lazy(() => import("./pages/delivery/AvailableDeliveries"));
const ActiveDeliveries = lazy(() => import("./pages/delivery/ActiveDeliveries"));
const DeliveryOrderDetails = lazy(() => import("./pages/delivery/DeliveryOrderDetails"));
const DeliveryHistory = lazy(() => import("./pages/delivery/DeliveryHistory"));
const DeliveryEarnings = lazy(() => import("./pages/delivery/DeliveryEarnings"));
const DeliveryProfile = lazy(() => import("./pages/delivery/DeliveryProfile"));

function RouteFallback() {
  return (
    <div
      role="status"
      className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm font-medium text-[#64748B]"
    >
      Loading page...
    </div>
  );
}

function App() {
  useGetCurrentUser();
  const { userData, authLoading } = useSelector((state) => state.user);

  useEffect(() => {
    if (userData?._id) {
      connectSocket();
    } else if (!authLoading) {
      disconnectSocket();
    }
  }, [userData?._id, authLoading]);

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/restaurant/:id" element={<RestaurantDetails />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/orders/:orderId" element={<OrderDetails />} />
        <Route path="/reviews" element={<MyReviews />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/addresses" element={<Addresses />} />
        <Route path="/owner" element={<OwnerRoute />}>
          <Route index element={<OwnerDashboard />} />
          <Route path="restaurant" element={<OwnerRestaurant />} />
          <Route path="menu" element={<OwnerMenu />} />
          <Route path="orders" element={<OwnerOrders />} />
          <Route path="orders/:orderId" element={<OwnerOrderDetails />} />
          <Route path="reviews" element={<OwnerReviews />} />
          <Route path="analytics" element={<OwnerAnalytics />} />
        </Route>
        <Route path="/delivery" element={<DeliveryRoute />}>
          <Route index element={<DeliveryDashboard />} />
          <Route path="available" element={<AvailableDeliveries />} />
          <Route path="active" element={<ActiveDeliveries />} />
          <Route path="order/:orderId" element={<DeliveryOrderDetails />} />
          <Route path="history" element={<DeliveryHistory />} />
          <Route path="earnings" element={<DeliveryEarnings />} />
          <Route path="profile" element={<DeliveryProfile />} />
        </Route>
        <Route path="/signup" element={<SignUp />} />
        <Route path="/signin" element={<SignIn />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
      </Routes>
    </Suspense>
  );
}

export default App;
