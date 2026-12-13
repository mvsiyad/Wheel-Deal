import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import WebhookEvent from "../models/WebhookEvent.js";
import {
  verifyCheckoutSignature,
  verifyWebhookSignature,
} from "../configs/razorpay.js";
import { confirmBookingPayment } from "../services/paymentService.js";

// POST /api/payments/verify
export const verifyPayment = async (req, res, next) => {
  try {
    const {
      bookingId,
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature,
    } = req.body;

    if (!mongoose.isValidObjectId(bookingId)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid bookingId" });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res
        .status(404)
        .json({ success: false, message: "Booking not found" });
    }

    if (booking.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    if (booking.razorpayOrderId && booking.razorpayOrderId !== orderId) {
      return res
        .status(400)
        .json({ success: false, message: "Order ID mismatch" });
    }

    const isValid = verifyCheckoutSignature({
      orderId,
      paymentId,
      signature,
    });
    if (!isValid) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid payment signature" });
    }

    const result = await confirmBookingPayment({
      bookingId,
      orderId,
      paymentId,
    });

    if (result.status === "refund_needed") {
      return res.status(409).json({
        success: false,
        message:
          "Hold expired and car was booked by another user. Marked for refund.",
        booking: result.booking,
      });
    }

    res.json({
      success: true,
      message: "Payment verified and booking confirmed",
      booking: result.booking,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/payments/webhook (raw body parser required before express.json)
export const handleWebhook = async (req, res, next) => {
  let eventRecord = null;
  try {
    const signature = req.headers["x-razorpay-signature"];
    const isValid = verifyWebhookSignature({
      rawBody: req.body,
      signature: typeof signature === "string" ? signature : "",
    });

    if (!isValid) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid webhook signature" });
    }

    const rawText = Buffer.isBuffer(req.body)
      ? req.body.toString("utf8")
      : String(req.body || "");
    const payload = JSON.parse(rawText);
    const eventType = payload.event || "unknown";
    const eventIdHeader = req.headers["x-razorpay-event-id"];
    const eventId =
      typeof eventIdHeader === "string" && eventIdHeader.trim()
        ? eventIdHeader.trim()
        : payload.id;

    if (!eventId) {
      return res
        .status(400)
        .json({ success: false, message: "Missing x-razorpay-event-id" });
    }

    const existingEvent = await WebhookEvent.findOne({ eventId });
    if (existingEvent?.status === "processed") {
      return res.json({ success: true, duplicate: true });
    }

    if (existingEvent?.status === "failed") {
      eventRecord = await WebhookEvent.findByIdAndUpdate(
        existingEvent._id,
        {
          $set: { status: "processing", receivedAt: new Date() },
          $unset: { errorMessage: 1 },
        },
        { returnDocument: "after" }
      );
    } else if (!existingEvent) {
      try {
        eventRecord = await WebhookEvent.create({
          eventId,
          type: eventType,
          status: "processing",
        });
      } catch (err) {
        if (err?.code === 11000) {
          return res.json({ success: true, duplicate: true });
        }
        throw err;
      }
    } else {
      return res.json({ success: true, duplicate: true });
    }

    const paymentEntity = payload?.payload?.payment?.entity;
    const orderEntity = payload?.payload?.order?.entity;
    const orderId = paymentEntity?.order_id || orderEntity?.id;
    const paymentId = paymentEntity?.id;

    if (eventType === "payment.captured" || eventType === "order.paid") {
      if (orderId) {
        await confirmBookingPayment({ orderId, paymentId });
      }
    } else if (eventType === "payment.failed") {
      // Out-of-order tolerance: only log/update if booking is still pending.
      if (orderId) {
        await Booking.updateOne(
          { razorpayOrderId: orderId, status: "pending" },
          { $set: { status: "pending" } }
        );
      }
    }

    await WebhookEvent.updateOne(
      { _id: eventRecord._id },
      { $set: { status: "processed", processedAt: new Date() } }
    );

    res.json({ success: true });
  } catch (error) {
    if (eventRecord?._id) {
      await WebhookEvent.updateOne(
        { _id: eventRecord._id },
        { $set: { status: "failed", errorMessage: error.message } }
      );
    }
    next(error);
  }
};
