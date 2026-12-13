import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import BookingDay from "../models/BookingDay.js";
import Car from "../models/Car.js";
import { getBookedDays, toUtcMidnight } from "../utils/bookingDates.js";
import { createRazorpayOrder } from "../configs/razorpay.js";

const HOLD_TTL_MS = 15 * 60 * 1000;

const isConflictError = (error) =>
  error?.code === 11000 ||
  error?.errorResponse?.code === 11000 ||
  error?.code === 112 ||
  error?.errorLabels?.includes("TransientTransactionError") ||
  /duplicate key/i.test(error?.message || "");

/**
 * Finds available cars for a date range, optionally filtered by location.
 */
const findAvailableCars = async ({ location, pickupDate, returnDate }) => {
  const days = getBookedDays(pickupDate, returnDate);
  if (days.length === 0) {
    return [];
  }

  const now = new Date();
  const busyCarIds = await BookingDay.distinct("carId", {
    day: { $in: days },
    $or: [
      { expiresAt: { $exists: false } },
      { expiresAt: null },
      { expiresAt: { $gt: now } },
    ],
  });

  const filter = {
    isAvailable: true,
    _id: { $nin: busyCarIds },
  };
  if (location) {
    filter.location = location;
  }

  return Car.find(filter);
};

// POST /api/bookings/check-availability
export const checkAvailabilityOfCars = async (req, res, next) => {
  try {
    const { location, pickupDate, returnDate } = req.body;
    const availableCars = await findAvailableCars({
      location,
      pickupDate,
      returnDate,
    });
    res.json({ success: true, availableCars });
  } catch (error) {
    next(error);
  }
};

// GET /api/cars/availability?pickupDate=YYYY-MM-DD&returnDate=YYYY-MM-DD&location=...
export const getCarsAvailability = async (req, res, next) => {
  try {
    const { location, pickupDate, returnDate } = req.query;
    if (!pickupDate || !returnDate) {
      return res.status(400).json({
        success: false,
        message: "pickupDate and returnDate query parameters are required",
      });
    }

    const days = getBookedDays(String(pickupDate), String(returnDate));
    if (days.length === 0) {
      return res.status(400).json({
        success: false,
        message: "returnDate must be after pickupDate",
      });
    }

    const availableCars = await findAvailableCars({
      location: location ? String(location) : undefined,
      pickupDate: String(pickupDate),
      returnDate: String(returnDate),
    });

    res.json({ success: true, availableCars });
  } catch (error) {
    if (error.message === "Invalid date") {
      return res.status(400).json({ success: false, message: "Invalid date" });
    }
    next(error);
  }
};

// POST /api/bookings/create
export const createBooking = async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    const { _id } = req.user;
    const { car, pickupDate, returnDate } = req.body;

    if (!mongoose.isValidObjectId(car)) {
      return res.status(400).json({ success: false, message: "Invalid car id" });
    }

    const carData = await Car.findById(car);
    if (!carData) {
      return res.status(404).json({ success: false, message: "Car not found" });
    }
    if (!carData.isAvailable) {
      return res
        .status(409)
        .json({ success: false, message: "Car is not available" });
    }

    const days = getBookedDays(pickupDate, returnDate);
    if (days.length === 0) {
      return res.status(400).json({
        success: false,
        message: "returnDate must be after pickupDate",
      });
    }

    const price = carData.pricePerDay * days.length;
    const amount = Math.round(price * 100);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + HOLD_TTL_MS);

    let createdBooking;

    await session.withTransaction(async () => {
      // TTL cleanup in MongoDB is not instant, so clear expired holds for these days first.
      const expiredHolds = await BookingDay.find({
        carId: car,
        day: { $in: days },
        expiresAt: { $lte: now },
      }).session(session);

      if (expiredHolds.length > 0) {
        const expiredBookingIds = [
          ...new Set(expiredHolds.map((hold) => hold.bookingId.toString())),
        ];
        await BookingDay.deleteMany({
          _id: { $in: expiredHolds.map((hold) => hold._id) },
        }).session(session);
        await Booking.updateMany(
          { _id: { $in: expiredBookingIds }, status: "pending" },
          { $set: { status: "expired" } }
        ).session(session);
      }

      const [booking] = await Booking.create(
        [
          {
            car,
            owner: carData.owner,
            user: _id,
            pickupDate: toUtcMidnight(pickupDate),
            returnDate: toUtcMidnight(returnDate),
            price,
            amount,
            status: "pending",
            expiresAt,
          },
        ],
        { session }
      );

      await BookingDay.insertMany(
        days.map((day) => ({
          carId: car,
          day,
          bookingId: booking._id,
          expiresAt,
        })),
        { session, ordered: true }
      );

      createdBooking = booking;
    });

    let order;
    try {
      order = await createRazorpayOrder({
        amount,
        receipt: createdBooking._id.toString(),
      });
    } catch (orderError) {
      await BookingDay.deleteMany({ bookingId: createdBooking._id });
      await Booking.deleteOne({ _id: createdBooking._id });
      throw orderError;
    }

    const updatedBooking = await Booking.findByIdAndUpdate(
      createdBooking._id,
      { $set: { razorpayOrderId: order.id } },
      { returnDocument: "after" }
    );

    res.json({
      success: true,
      message: "Booking Created",
      booking: updatedBooking,
      order: {
        id: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId: process.env.RAZORPAY_KEY_ID,
      },
    });
  } catch (error) {
    if (isConflictError(error)) {
      return res
        .status(409)
        .json({ success: false, message: "Car is no longer available" });
    }
    next(error);
  } finally {
    await session.endSession();
  }
};

// POST /api/bookings/:id/cancel
export const cancelBooking = async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid booking id" });
    }

    const booking = await Booking.findById(id);
    if (!booking) {
      return res
        .status(404)
        .json({ success: false, message: "Booking not found" });
    }

    const actorId = req.user._id.toString();
    const isParticipant =
      booking.user.toString() === actorId ||
      booking.owner.toString() === actorId;
    if (!isParticipant) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    if (booking.status === "cancelled") {
      return res.json({ success: true, message: "Booking cancelled" });
    }

    await session.withTransaction(async () => {
      await Booking.updateOne(
        { _id: booking._id },
        { $set: { status: "cancelled" }, $unset: { expiresAt: 1 } },
        { session }
      );
      await BookingDay.deleteMany({ bookingId: booking._id }, { session });
    });

    res.json({ success: true, message: "Booking cancelled" });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
};

// GET /api/bookings/user
export const getUserBookings = async (req, res, next) => {
  try {
    const { _id } = req.user;
    const bookings = await Booking.find({ user: _id })
      .populate("car")
      .sort({ createdAt: -1 });
    res.json({ success: true, bookings });
  } catch (error) {
    next(error);
  }
};

// GET /api/bookings/owner
export const getOwnerBookings = async (req, res, next) => {
  try {
    if (req.user.role !== "owner") {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }
    const bookings = await Booking.find({ owner: req.user._id })
      .populate("car user")
      .select("-user.password")
      .sort({ createdAt: -1 });
    res.json({ success: true, bookings });
  } catch (error) {
    next(error);
  }
};

// POST /api/bookings/change-status
export const changeBookingStatus = async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    const { _id } = req.user;
    const { bookingId, status } = req.body;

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

    if (booking.owner.toString() !== _id.toString()) {
      return res.status(403).json({ success: false, message: "Unauthorized" });
    }

    await session.withTransaction(async () => {
      if (status === "confirmed") {
        await Booking.updateOne(
          { _id: booking._id },
          { $set: { status: "confirmed" }, $unset: { expiresAt: 1 } },
          { session }
        );
        await BookingDay.updateMany(
          { bookingId: booking._id },
          { $unset: { expiresAt: 1 } },
          { session }
        );
      } else if (status === "cancelled") {
        await Booking.updateOne(
          { _id: booking._id },
          { $set: { status: "cancelled" }, $unset: { expiresAt: 1 } },
          { session }
        );
        await BookingDay.deleteMany({ bookingId: booking._id }, { session });
      } else {
        await Booking.updateOne(
          { _id: booking._id },
          { $set: { status } },
          { session }
        );
      }
    });

    return res.json({ success: true, message: "Status Updated" });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
};
