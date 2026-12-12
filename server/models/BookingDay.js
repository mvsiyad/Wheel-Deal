import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

const bookingDaySchema = new mongoose.Schema(
  {
    carId: { type: ObjectId, ref: "Car", required: true },
    day: { type: String, required: true }, // YYYY-MM-DD in UTC
    bookingId: { type: ObjectId, ref: "Booking", required: true },
    expiresAt: { type: Date },
  },
  { timestamps: true }
);

// Guarantees no two bookings can hold the same car on the same day.
bookingDaySchema.index({ carId: 1, day: 1 }, { unique: true });

// Automatically removes expired pending holds when expiresAt is set.
bookingDaySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const BookingDay = mongoose.model("BookingDay", bookingDaySchema);
export default BookingDay;
