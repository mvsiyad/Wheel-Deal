import express from "express";
import cors from "cors";
import userRouter from "./routes/userRoutes.js";
import ownerRouter from "./routes/ownerRoutes.js";
import bookingRouter from "./routes/bookingRoutes.js";
import carRouter from "./routes/carRoutes.js";
import paymentRouter from "./routes/paymentRoutes.js";
import { handleWebhook } from "./controllers/paymentController.js";
import { errorHandler } from "./middleware/errorHandler.js";

const app = express();

// Middleware
app.use(cors());

// Razorpay webhook requires raw body before express.json() parses the payload
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  handleWebhook
);

app.use(express.json());

// Routes
app.get("/", (req, res) => res.send("Server is running"));
app.use("/api/user", userRouter);
app.use("/api/owner", ownerRouter);
app.use("/api/bookings", bookingRouter);
app.use("/api/cars", carRouter);
app.use("/api/payments", paymentRouter);

// Central error handler
app.use(errorHandler);

export default app;
