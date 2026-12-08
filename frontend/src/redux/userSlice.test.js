import { describe, expect, it } from "vitest";
import userReducer, { clearUserData, setUserData } from "./userSlice.js";

describe("userSlice", () => {
  it("starts with authLoading true and updates cleanly on setUserData and clearUserData", () => {
    const initial = userReducer(undefined, { type: "@@INIT" });
    expect(initial.userData).toBeNull();
    expect(initial.authLoading).toBe(true);

    const loggedIn = userReducer(
      initial,
      setUserData({ _id: "u1", fullName: "Alice", role: "user" })
    );
    expect(loggedIn.userData.fullName).toBe("Alice");
    expect(loggedIn.authLoading).toBe(false);

    const loggedOut = userReducer(loggedIn, clearUserData());
    expect(loggedOut.userData).toBeNull();
    expect(loggedOut.authLoading).toBe(false);
  });
});
