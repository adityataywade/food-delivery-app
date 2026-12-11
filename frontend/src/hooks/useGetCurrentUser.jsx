import { useEffect } from "react";
import { useDispatch } from "react-redux";
import apiClient from "../api/client";
import { fetchCart } from "../redux/cartSlice";
import { setUserData } from "../redux/userSlice";

const useGetCurrentUser = () => {
  const dispatch = useDispatch();

  useEffect(() => {
    let cancelled = false;

    const fetchUser = async () => {
      try {
        const result = await apiClient.get("/api/user/current");
        if (!cancelled) {
          dispatch(setUserData(result.data));
          if (result.data?._id) {
            dispatch(fetchCart());
          }
        }
      } catch {
        if (!cancelled) {
          dispatch(setUserData(null));
        }
      }
    };

    fetchUser();

    return () => {
      cancelled = true;
    };
  }, [dispatch]);
};

export default useGetCurrentUser;
