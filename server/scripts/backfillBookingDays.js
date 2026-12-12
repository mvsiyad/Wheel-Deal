import "dotenv/config";
import mongoose from "mongoose";
import connectDB from "../configs/db.js";
import Booking from "../models/Booking.js";
import BookingDay from "../models/BookingDay.js";
import { getBookedDays } from "../utils/bookingDates.js";

const backfill = async () => {
  await connectDB();
  await BookingDay.syncIndexes();

  const bookings = await Booking.find({
    status: { $in: ["pending", "confirmed"] },
  }).sort({ createdAt: 1 });

  let backfilled = 0;
  let skipped = 0;
  let conflicts = 0;

  for (const booking of bookings) {
    const existing = await BookingDay.exists({ bookingId: booking._id });
    if (existing) {
      skipped += 1;
      continue;
    }

    const days = getBookedDays(booking.pickupDate, booking.returnDate);
    if (days.length === 0) {
      console.warn(
        `[Skip] Booking ${booking._id} has invalid range (${booking.pickupDate} -> ${booking.returnDate})`
      );
      skipped += 1;
      continue;
    }

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const docs = days.map((day) => ({
          carId: booking.car,
          day,
          bookingId: booking._id,
          ...(booking.status === "pending" && booking.expiresAt
            ? { expiresAt: booking.expiresAt }
            : {}),
        }));
        await BookingDay.insertMany(docs, { session, ordered: true });
      });
      backfilled += 1;
    } catch (error) {
      if (error?.code === 11000 || /duplicate key/i.test(error?.message || "")) {
        conflicts += 1;
        console.error(
          `[Conflict] Booking ${booking._id} (car=${booking.car}, ${booking.pickupDate.toISOString().slice(0, 10)} -> ${booking.returnDate.toISOString().slice(0, 10)}) overlaps with an existing BookingDay`
        );
      } else {
        throw error;
      }
    } finally {
      await session.endSession();
    }
  }

  console.log(
    `Backfill complete: ${backfilled} backfilled, ${skipped} skipped, ${conflicts} conflicts`
  );
  await mongoose.disconnect();
};

backfill().catch(async (error) => {
  console.error("Backfill failed:", error);
  await mongoose.disconnect();
  process.exit(1);
});
