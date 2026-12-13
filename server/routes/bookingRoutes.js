import express from "express";
import {
  cancelBooking,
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
bookingRouter.post("/", protect, validate(createBookingSchema), createBooking);
bookingRouter.post("/create", protect, validate(createBookingSchema), createBooking);
bookingRouter.post("/:id/cancel", protect, cancelBooking);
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
