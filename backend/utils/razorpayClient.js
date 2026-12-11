import crypto from "node:crypto";
import Razorpay from "razorpay";
import AppError from "./AppError.js";
import { safeEqualHex } from "./otp.js";

function getRazorpayCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || "";
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "";
  return { keyId, keySecret, webhookSecret };
}

function createSdkClient() {
  const { keyId, keySecret } = getRazorpayCredentials();
  if (!keyId || !keySecret) {
    throw new AppError(
      "Razorpay test credentials are not configured on the server",
      503
    );
  }
  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
}

export function isRazorpayConfigured() {
  const { keyId, keySecret } = getRazorpayCredentials();
  return Boolean(keyId && keySecret);
}

export function getRazorpayKeyId() {
  return getRazorpayCredentials().keyId || null;
}

export function verifyRazorpayPaymentSignature({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
}) {
  const { keySecret } = getRazorpayCredentials();
  if (!keySecret) {
    throw new AppError(
      "Razorpay test credentials are not configured on the server",
      503
    );
  }
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

  return safeEqualHex(expected, String(razorpaySignature).trim());
}

export function verifyRazorpayWebhookSignature(rawBody, signatureHeader) {
  const { webhookSecret } = getRazorpayCredentials();
  if (!webhookSecret) {
    throw new AppError(
      "Razorpay webhook secret is not configured on the server",
      503
    );
  }
  if (!rawBody || !signatureHeader) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  return safeEqualHex(expected, String(signatureHeader).trim());
}

export async function createRazorpayOrder({ amount, currency = "INR", receipt, notes }) {
  const client = createSdkClient();
  return client.orders.create({
    amount,
    currency,
    receipt,
    notes,
  });
}

export const razorpayService = {
  isConfigured: isRazorpayConfigured,
  getKeyId: getRazorpayKeyId,
  createOrder: createRazorpayOrder,
  verifyPaymentSignature: verifyRazorpayPaymentSignature,
  verifyWebhookSignature: verifyRazorpayWebhookSignature,
};
