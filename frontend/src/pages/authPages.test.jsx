// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import userReducer from "../redux/userSlice";
import cartReducer from "../redux/cartSlice";
import SignIn from "./SignIn";
import SignUp from "./SignUp";
import ForgotPassword from "./ForgotPassword";
import Profile from "./Profile";
import Navbar from "../components/Navbar";
import apiClient from "../api/client";
import { signInWithPopup } from "firebase/auth";

vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: vi.fn(function GoogleAuthProvider() {}),
  signInWithPopup: vi.fn(),
  getAuth: vi.fn(() => ({})),
}));

vi.mock("../../firebase", () => ({
  auth: {},
  app: {},
}));

function renderWithProviders(ui, { preloadedUser = null, initialEntries = ["/"] } = {}) {
  const store = configureStore({
    reducer: {
      user: userReducer,
      cart: cartReducer,
    },
    preloadedState: {
      user: {
        userData: preloadedUser,
        authLoading: false,
      },
      cart: { items: [] },
    },
  });

  return {
    store,
    ...render(
      <Provider store={store}>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </Provider>
    ),
  };
}

describe("Module 2 frontend auth, Navbar, and Profile flows", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("SignIn navigates to / on success and uses Firebase idToken for Google Auth", async () => {
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValueOnce({
      data: { _id: "u1", fullName: "Alice", email: "alice@example.com", role: "user" },
    });

    const { store } = renderWithProviders(
      <Routes>
        <Route path="/signin" element={<SignIn />} />
        <Route path="/" element={<div>Home Page</div>} />
      </Routes>,
      { initialEntries: ["/signin"] }
    );

    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "alice@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(screen.getByText("Home Page")).toBeTruthy();
    });
    expect(postSpy).toHaveBeenCalledWith("/api/auth/signin", {
      email: "alice@example.com",
      password: "Password123",
    });
    expect(store.getState().user.userData.fullName).toBe("Alice");
  });

  it("SignIn Google button sends verified idToken (never raw email/role)", async () => {
    signInWithPopup.mockResolvedValueOnce({
      user: {
        getIdToken: async () => "firebase-id-token-xyz",
      },
    });
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValueOnce({
      data: { _id: "u2", fullName: "Google User", email: "g@example.com", role: "user" },
    });

    renderWithProviders(
      <Routes>
        <Route path="/signin" element={<SignIn />} />
        <Route path="/" element={<div>Home Page</div>} />
      </Routes>,
      { initialEntries: ["/signin"] }
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign in with Google/i }));

    await waitFor(() => {
      expect(screen.getByText("Home Page")).toBeTruthy();
    });
    expect(postSpy).toHaveBeenCalledWith("/api/auth/google-auth", {
      idToken: "firebase-id-token-xyz",
    });
  });

  it("SignUp does not expose owner/deliveryPerson roles and redirects to /", async () => {
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValueOnce({
      data: { _id: "u3", fullName: "Bob User", email: "bob@example.com", role: "user" },
    });

    renderWithProviders(
      <Routes>
        <Route path="/signup" element={<SignUp />} />
        <Route path="/" element={<div>Home Page</div>} />
      </Routes>,
      { initialEntries: ["/signup"] }
    );

    expect(screen.queryByText("owner")).toBeNull();
    expect(screen.queryByText("deliveryPerson")).toBeNull();

    fireEvent.change(screen.getByLabelText("Full Name"), {
      target: { value: "Bob User" },
    });
    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "bob@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Mobile Number"), {
      target: { value: "9876543210" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign Up" }));

    await waitFor(() => {
      expect(screen.getByText("Home Page")).toBeTruthy();
    });
    expect(postSpy).toHaveBeenCalledWith("/api/auth/signup", {
      fullName: "Bob User",
      email: "bob@example.com",
      password: "Password123",
      mobile: "9876543210",
    });
  });

  it("ForgotPassword passes resetToken from verify-otp to reset-password", async () => {
    const postSpy = vi
      .spyOn(apiClient, "post")
      .mockResolvedValueOnce({ data: { success: true, message: "OTP sent" } })
      .mockResolvedValueOnce({
        data: { success: true, resetToken: "single-use-reset-token" },
      })
      .mockResolvedValueOnce({ data: { success: true } });

    renderWithProviders(
      <Routes>
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/signin" element={<div>SignIn Page</div>} />
      </Routes>,
      { initialEntries: ["/forgot-password"] }
    );

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "user@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Enter 6-digit OTP")).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText("Enter 6-digit OTP"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify OTP" }));

    await waitFor(() => {
      expect(screen.getByLabelText("New Password")).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText("New Password"), {
      target: { value: "NewPass123" },
    });
    fireEvent.change(screen.getByLabelText("Confirm Password"), {
      target: { value: "NewPass123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Reset Password" }));

    await waitFor(() => {
      expect(screen.getByText("SignIn Page")).toBeTruthy();
    });

    expect(postSpy).toHaveBeenNthCalledWith(3, "/api/auth/reset-password", {
      email: "user@example.com",
      resetToken: "single-use-reset-token",
      newPassword: "NewPass123",
    });
  });

  it("Navbar displays profile dropdown and clears Redux user on Sign out", async () => {
    const getSpy = vi.spyOn(apiClient, "get").mockResolvedValueOnce({
      data: { success: true },
    });

    const { store } = renderWithProviders(
      <Routes>
        <Route path="/" element={<Navbar />} />
      </Routes>,
      {
        preloadedUser: {
          _id: "u1",
          fullName: "Alice",
          email: "alice@example.com",
          role: "user",
        },
      }
    );

    fireEvent.click(screen.getByRole("button", { name: /Alice/i }));
    expect(screen.getByRole("menuitem", { name: /My Profile/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("menuitem", { name: /Sign out/i }));

    await waitFor(() => {
      expect(store.getState().user.userData).toBeNull();
    });
    expect(getSpy).toHaveBeenCalledWith("/api/auth/signout");
  });

  it("Profile loads user data, saves updates, and syncs Redux state", async () => {
    vi.spyOn(apiClient, "get").mockResolvedValueOnce({
      data: {
        success: true,
        user: {
          _id: "u1",
          fullName: "Alice",
          email: "alice@example.com",
          mobile: "9876543210",
          role: "user",
          authProvider: "local",
        },
      },
    });
    const patchSpy = vi.spyOn(apiClient, "patch").mockResolvedValueOnce({
      data: {
        success: true,
        message: "Profile updated successfully",
        user: {
          _id: "u1",
          fullName: "Alice Updated",
          email: "alice@example.com",
          mobile: "9988776655",
          role: "user",
          authProvider: "local",
        },
      },
    });

    const { store } = renderWithProviders(
      <Routes>
        <Route path="/profile" element={<Profile />} />
      </Routes>,
      {
        initialEntries: ["/profile"],
        preloadedUser: {
          _id: "u1",
          fullName: "Alice",
          email: "alice@example.com",
          mobile: "9876543210",
          role: "user",
        },
      }
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Full Name").value).toBe("Alice");
    });

    fireEvent.change(screen.getByLabelText("Full Name"), {
      target: { value: "Alice Updated" },
    });
    fireEvent.change(screen.getByLabelText("Mobile Number"), {
      target: { value: "9988776655" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(screen.getByText("Profile updated successfully")).toBeTruthy();
    });
    expect(patchSpy).toHaveBeenCalledWith("/api/user/profile", {
      fullName: "Alice Updated",
      mobile: "9988776655",
    });
    expect(store.getState().user.userData.fullName).toBe("Alice Updated");
    expect(store.getState().user.userData.mobile).toBe("9988776655");
  });
});
