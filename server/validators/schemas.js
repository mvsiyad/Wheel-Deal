import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
});

export const carIdSchema = z.object({
  carId: z.string().trim().min(1, "carId is required"),
});

export const carDataSchema = z.object({
  brand: z.string().trim().min(1, "Brand is required"),
  model: z.string().trim().min(1, "Model is required"),
  year: z.coerce.number().int().min(1900).max(2100),
  category: z.string().trim().min(1, "Category is required"),
  seating_capacity: z.coerce.number().int().positive(),
  fuel_type: z.string().trim().min(1, "Fuel type is required"),
  transmission: z.string().trim().min(1, "Transmission is required"),
  pricePerDay: z.coerce.number().positive("pricePerDay must be positive"),
  location: z.string().trim().min(1, "Location is required"),
  description: z.string().trim().min(1, "Description is required"),
});

export const checkAvailabilitySchema = z
  .object({
    location: z.string().trim().min(1, "Location is required"),
    pickupDate: z.string().min(1, "pickupDate is required"),
    returnDate: z.string().min(1, "returnDate is required"),
  })
  .refine((data) => new Date(data.returnDate) > new Date(data.pickupDate), {
    message: "returnDate must be after pickupDate",
  });

export const createBookingSchema = z
  .object({
    car: z.string().trim().min(1, "car is required"),
    pickupDate: z.string().min(1, "pickupDate is required"),
    returnDate: z.string().min(1, "returnDate is required"),
  })
  .refine((data) => new Date(data.returnDate) > new Date(data.pickupDate), {
    message: "returnDate must be after pickupDate",
  });

export const changeBookingStatusSchema = z.object({
  bookingId: z.string().trim().min(1, "bookingId is required"),
  status: z.enum(["pending", "confirmed", "cancelled"]),
});

export const verifyPaymentSchema = z.object({
  bookingId: z.string().trim().min(1, "bookingId is required"),
  razorpay_order_id: z.string().trim().min(1, "razorpay_order_id is required"),
  razorpay_payment_id: z
    .string()
    .trim()
    .min(1, "razorpay_payment_id is required"),
  razorpay_signature: z.string().trim().min(1, "razorpay_signature is required"),
});
