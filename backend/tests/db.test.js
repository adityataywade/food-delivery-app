import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import connectDb from "../config/db.js";

describe("connectDb", () => {
  it("throws when MongoDB URI is missing", async () => {
    await assert.rejects(
      () => connectDb(""),
      /MONGODB_URL is required to connect to MongoDB/
    );
  });

  it("rethrows connection errors so server startup fails safely", async () => {
    const originalError = new Error("connection refused");
    const connectMock = mock.method(mongoose, "connect", async () => {
      throw originalError;
    });
    const consoleMock = mock.method(console, "error", () => {});

    try {
      await assert.rejects(
        () => connectDb("mongodb://localhost:27017/unreachable"),
        /connection refused/
      );
      assert.equal(connectMock.mock.callCount(), 1);
    } finally {
      connectMock.mock.restore();
      consoleMock.mock.restore();
    }
  });
});
