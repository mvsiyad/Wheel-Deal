import express from "express";
import { getCarsAvailability } from "../controllers/bookingController.js";

const carRouter = express.Router();

carRouter.get("/availability", getCarsAvailability);

export default carRouter;
