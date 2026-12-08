import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import {
  classifyFirebaseError,
  verifyFirebaseIdToken,
} from "../utils/firebaseAdmin.js";

describe("firebaseAdmin verification and error classification", () => {
  const prevServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const prevGac = process.env.GOOGLE_APPLICATION_CREDENTIALS;

  afterEach(() => {
    if (prevServiceAccount === undefined) {
      delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    } else {
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON = prevServiceAccount;
    }

    if (prevGac === undefined) {
      delete process.env.GOOGLE_APPLICATION_CREDENTIALS;
    } else {
      process.env.GOOGLE_APPLICATION_CREDENTIALS = prevGac;
    }

    mock.restoreAll();
  });

  it("classifies credential, network, project mismatch, and token errors accurately", () => {
    assert.deepEqual(
      classifyFirebaseError({ code: "app/invalid-credential" }),
      {
        category: "configuration",
        code: "app/invalid-credential",
        statusCode: 503,
        publicMessage: "Google authentication service is misconfigured",
      }
    );

    assert.deepEqual(
      classifyFirebaseError({
        code: "auth/argument-error",
        message: "Error fetching public keys for Google certs: ETIMEDOUT",
      }),
      {
        category: "network",
        code: "auth/argument-error",
        statusCode: 503,
        publicMessage:
          "Unable to reach Google authentication servers. Please try again.",
      }
    );

    assert.deepEqual(
      classifyFirebaseError({
        code: "auth/id-token-expired",
        message: "Firebase ID token has expired.",
      }),
      {
        category: "token_invalid",
        code: "auth/id-token-expired",
        statusCode: 401,
        publicMessage: "Firebase ID token has expired",
      }
    );

    assert.deepEqual(
      classifyFirebaseError({
        code: "auth/argument-error",
        message: 'Firebase ID token has incorrect "aud" (audience) claim.',
      }),
      {
        category: "project_mismatch",
        code: "auth/argument-error",
        statusCode: 401,
        publicMessage: "Invalid Firebase ID token",
      }
    );
  });

  it("disables revocation check when no service account credentials are configured", async () => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    delete process.env.GOOGLE_APPLICATION_CREDENTIALS;

    let observedCheckRevoked = null;
    const mockAuthClient = {
      verifyIdToken: async (_token, checkRevoked) => {
        observedCheckRevoked = checkRevoked;
        return {
          uid: "uid-1",
          email: "user@gmail.com",
          email_verified: true,
          name: "User",
        };
      },
    };

    const decoded = await verifyFirebaseIdToken("mock.jwt.token", {
      authClient: mockAuthClient,
    });

    assert.equal(observedCheckRevoked, false);
    assert.equal(decoded.email, "user@gmail.com");
  });

  it("enables revocation check when service account credentials are configured", async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      project_id: "zomato-project-1cc07",
      client_email: "svc@zomato-project-1cc07.iam.gserviceaccount.com",
      private_key: "fake-key",
    });

    let observedCheckRevoked = null;
    const mockAuthClient = {
      verifyIdToken: async (_token, checkRevoked) => {
        observedCheckRevoked = checkRevoked;
        return {
          uid: "uid-2",
          email: "user2@gmail.com",
          email_verified: true,
        };
      },
    };

    await verifyFirebaseIdToken("mock.jwt.token", {
      authClient: mockAuthClient,
    });

    assert.equal(observedCheckRevoked, true);
  });

  it("logs only safe diagnostic metadata (never tokens or secrets) on failure", async () => {
    const loggedEntries = [];
    mock.method(console, "error", (...args) => {
      loggedEntries.push(args);
    });

    const sensitiveToken = "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.SECRET_PAYLOAD.SIG";
    const mockAuthClient = {
      verifyIdToken: async () => {
        const err = new Error("Credential lookup failed");
        err.code = "app/invalid-credential";
        throw err;
      },
    };

    await assert.rejects(
      () =>
        verifyFirebaseIdToken(sensitiveToken, {
          authClient: mockAuthClient,
          checkRevoked: true,
        }),
      (err) => err.statusCode === 503
    );

    assert.equal(loggedEntries.length, 1);
    const serialized = JSON.stringify(loggedEntries[0]);
    assert.equal(serialized.includes(sensitiveToken), false);
    assert.match(serialized, /configuration/);
    assert.match(serialized, /app\/invalid-credential/);
  });
});
