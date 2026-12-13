import crypto from "node:crypto";
import Razorpay from "razorpay";

let razorpayInstance = null;

/**
 * Overrides the Razorpay client instance (used in automated tests).
 */
export const setRazorpayClient = (client) => {
  razorpayInstance = client;
};

/**
 * Returns a lazily initialized Razorpay SDK instance.
 */
export const getRazorpayClient = () => {
  if (!razorpayInstance) {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      throw new Error(
        "RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be configured"
      );
    }
    razorpayInstance = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });
  }
  return razorpayInstance;
};

/**
 * Creates a Razorpay order for the given server-computed amount in paise.
 */
export const createRazorpayOrder = async ({ amount, receipt }) => {
  const client = getRazorpayClient();
  return client.orders.create({
    amount,
    currency: "INR",
    receipt,
  });
};

const safeHexEqual = (expectedHex, actualHex) => {
  if (typeof actualHex !== "string" || expectedHex.length !== actualHex.length) {
    return false;
  }
  return crypto.timingSafeEqual(
    Buffer.from(expectedHex, "utf8"),
    Buffer.from(actualHex, "utf8")
  );
};

/**
 * Verifies the Razorpay Checkout HMAC SHA256 signature of order_id|payment_id.
 */
export const verifyCheckoutSignature = ({
  orderId,
  paymentId,
  signature,
  secret = process.env.RAZORPAY_KEY_SECRET,
}) => {
  if (!secret || !orderId || !paymentId || !signature) {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  return safeHexEqual(expected, signature);
};

/**
 * Verifies the X-Razorpay-Signature header against the raw webhook request body.
 */
export const verifyWebhookSignature = ({
  rawBody,
  signature,
  webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET,
}) => {
  if (!webhookSecret || !rawBody || !signature) {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");
  return safeHexEqual(expected, signature);
};
