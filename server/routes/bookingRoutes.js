import express from "express";
import {
  changeBookingStatus,
  checkAvailabilityOfCars,
  createBooking,
  getOwnerBookings,
  getUserBookings,
} from "../controllers/bookingController.js";
import { protect, requireOwner } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import {
  changeBookingStatusSchema,
  checkAvailabilitySchema,
  createBookingSchema,
} from "../validators/schemas.js";

const bookingRouter = express.Router();

bookingRouter.post(
  "/check-availability",
  validate(checkAvailabilitySchema),
  checkAvailabilityOfCars
);
bookingRouter.post("/create", protect, validate(createBookingSchema), createBooking);
bookingRouter.get("/user", protect, getUserBookings);
bookingRouter.get("/owner", protect, requireOwner, getOwnerBookings);
bookingRouter.post(
  "/change-status",
  protect,
  requireOwner,
  validate(changeBookingStatusSchema),
  changeBookingStatus
);

export default bookingRouter;
