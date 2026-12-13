import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import BookingDay from "../models/BookingDay.js";
import { getBookedDays } from "../utils/bookingDates.js";

const isConflictError = (error) =>
  error?.code === 11000 ||
  error?.errorResponse?.code === 11000 ||
  error?.code === 112 ||
  error?.errorLabels?.includes("TransientTransactionError") ||
  /duplicate key/i.test(error?.message || "");

/**
 * Confirms a booking payment idempotently.
 * If the 15-minute hold has expired, attempts to re-claim the days;
 * if another booking already took them, marks the booking as refund_needed.
 */
export const confirmBookingPayment = async ({
  bookingId,
  orderId,
  paymentId,
}) => {
  const query = bookingId ? { _id: bookingId } : { razorpayOrderId: orderId };
  const existing = await Booking.findOne(query);

  if (!existing) {
    return { found: false };
  }

  if (existing.status === "confirmed") {
    if (!existing.razorpayPaymentId && paymentId) {
      await Booking.updateOne(
        { _id: existing._id },
        { $set: { razorpayPaymentId: paymentId }, $unset: { expiresAt: 1 } }
      );
    }
    await BookingDay.updateMany(
      { bookingId: existing._id },
      { $unset: { expiresAt: 1 } }
    );
    const updated = await Booking.findById(existing._id);
    return { found: true, status: "confirmed", booking: updated };
  }

  if (existing.status === "refund_needed") {
    return { found: true, status: "refund_needed", booking: existing };
  }

  if (existing.status === "cancelled") {
    const updated = await Booking.findByIdAndUpdate(
      existing._id,
      {
        $set: {
          status: "refund_needed",
          ...(paymentId ? { razorpayPaymentId: paymentId } : {}),
        },
        $unset: { expiresAt: 1 },
      },
      { returnDocument: "after" }
    );
    return { found: true, status: "refund_needed", booking: updated };
  }

  const now = new Date();
  const isHoldActive =
    existing.status === "pending" &&
    existing.expiresAt &&
    existing.expiresAt > now;

  const session = await mongoose.startSession();
  try {
    let confirmedBooking;

    await session.withTransaction(async () => {
      const booking = await Booking.findById(existing._id).session(session);
      if (!booking) {
        return;
      }

      if (isHoldActive) {
        const heldCount = await BookingDay.countDocuments({
          bookingId: booking._id,
        }).session(session);

        if (heldCount > 0) {
          confirmedBooking = await Booking.findByIdAndUpdate(
            booking._id,
            {
              $set: {
                status: "confirmed",
                ...(paymentId ? { razorpayPaymentId: paymentId } : {}),
              },
              $unset: { expiresAt: 1 },
            },
            { session, returnDocument: "after" }
          );
          await BookingDay.updateMany(
            { bookingId: booking._id },
            { $unset: { expiresAt: 1 } },
            { session }
          );
          return;
        }
      }

      // Hold expired (or days were cleared): try to re-claim the days atomically.
      const days = getBookedDays(booking.pickupDate, booking.returnDate);

      await BookingDay.deleteMany({
        carId: booking.car,
        day: { $in: days },
        expiresAt: { $lte: now },
      }).session(session);

      await BookingDay.deleteMany({ bookingId: booking._id }).session(session);

      await BookingDay.insertMany(
        days.map((day) => ({
          carId: booking.car,
          day,
          bookingId: booking._id,
        })),
        { session, ordered: true }
      );

      confirmedBooking = await Booking.findByIdAndUpdate(
        booking._id,
        {
          $set: {
            status: "confirmed",
            ...(paymentId ? { razorpayPaymentId: paymentId } : {}),
          },
          $unset: { expiresAt: 1 },
        },
        { session, returnDocument: "after" }
      );
    });

    return { found: true, status: "confirmed", booking: confirmedBooking };
  } catch (error) {
    if (isConflictError(error)) {
      const refundBooking = await Booking.findByIdAndUpdate(
        existing._id,
        {
          $set: {
            status: "refund_needed",
            ...(paymentId ? { razorpayPaymentId: paymentId } : {}),
          },
          $unset: { expiresAt: 1 },
        },
        { returnDocument: "after" }
      );
      return { found: true, status: "refund_needed", booking: refundBooking };
    }
    throw error;
  } finally {
    await session.endSession();
  }
};
