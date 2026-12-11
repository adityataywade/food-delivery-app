import mongoose from "mongoose";

function isTransactionUnsupportedError(error) {
  const msg = String(error?.message || "");
  return (
    msg.includes("Transaction numbers are only allowed on a replica set") ||
    msg.includes("Client must be connected") ||
    msg.includes("sessions are not supported")
  );
}

/**
 * Runs workFn inside a MongoDB ACID transaction when connected to a replica set,
 * falling back gracefully in unit-test or standalone environments.
 */
export async function runWithOptionalTransaction(workFn) {
  if (mongoose.connection.readyState !== 1) {
    return workFn(null);
  }

  let session = null;
  try {
    session = await mongoose.startSession();
    let result;
    await session.withTransaction(async () => {
      result = await workFn(session);
    });
    return result;
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      if (process.env.NODE_ENV !== "test") {
        console.warn("[db] MongoDB transactions unavailable; running without session");
      }
      return workFn(null);
    }
    throw error;
  } finally {
    if (session) {
      await session.endSession().catch(() => {});
    }
  }
}
