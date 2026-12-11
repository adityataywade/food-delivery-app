import { Route, Routes } from "react-router-dom";
import SignUp from "./pages/SignUp";
import SignIn from "./pages/SignIn";
import ForgotPassword from "./pages/ForgotPassword";
import Home from "./pages/Home";
import RestaurantDetails from "./pages/RestaurantDetails";
import Profile from "./pages/Profile";
import Cart from "./pages/Cart";
import Addresses from "./pages/Addresses";
import Checkout from "./pages/Checkout";
import Orders from "./pages/Orders";
import OrderDetails from "./pages/OrderDetails";
import OwnerRoute from "./components/OwnerRoute";
import OwnerDashboard from "./pages/owner/OwnerDashboard";
import OwnerRestaurant from "./pages/owner/OwnerRestaurant";
import OwnerMenu from "./pages/owner/OwnerMenu";
import OwnerOrders from "./pages/owner/OwnerOrders";
import OwnerOrderDetails from "./pages/owner/OwnerOrderDetails";
import OwnerAnalytics from "./pages/owner/OwnerAnalytics";
import useGetCurrentUser from "./hooks/useGetCurrentUser";

function App() {
  useGetCurrentUser();
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/restaurant/:id" element={<RestaurantDetails />} />
      <Route path="/cart" element={<Cart />} />
      <Route path="/checkout" element={<Checkout />} />
      <Route path="/orders" element={<Orders />} />
      <Route path="/orders/:orderId" element={<OrderDetails />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="/addresses" element={<Addresses />} />
      <Route path="/owner" element={<OwnerRoute />}>
        <Route index element={<OwnerDashboard />} />
        <Route path="restaurant" element={<OwnerRestaurant />} />
        <Route path="menu" element={<OwnerMenu />} />
        <Route path="orders" element={<OwnerOrders />} />
        <Route path="orders/:orderId" element={<OwnerOrderDetails />} />
        <Route path="analytics" element={<OwnerAnalytics />} />
      </Route>
      <Route path="/signup" element={<SignUp />} />
      <Route path="/signin" element={<SignIn />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
    </Routes>
  );
}

export default App;
