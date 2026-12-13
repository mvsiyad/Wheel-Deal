import express from "express";
import { protect } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { verifyPaymentSchema } from "../validators/schemas.js";
import { verifyPayment } from "../controllers/paymentController.js";

const paymentRouter = express.Router();

paymentRouter.post(
  "/verify",
  protect,
  validate(verifyPaymentSchema),
  verifyPayment
);

export default paymentRouter;
