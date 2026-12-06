import jwt from "jsonwebtoken";
import User from "../models/User.js";

/**
 * Verifies the JWT from the Authorization header and attaches req.user.
 */
export const protect = async (req, res, next) => {
  const rawHeader = req.headers.authorization;
  if (!rawHeader) {
    return res.status(401).json({ success: false, message: "Not authorized" });
  }

  const token = rawHeader.startsWith("Bearer ")
    ? rawHeader.slice(7).trim()
    : rawHeader.trim();

  if (!token) {
    return res.status(401).json({ success: false, message: "Not authorized" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = typeof decoded === "string" ? decoded : decoded?.userId || decoded?.id;

    if (!userId) {
      return res.status(401).json({ success: false, message: "Not authorized" });
    }

    const user = await User.findById(userId).select("-password");
    if (!user) {
      return res.status(401).json({ success: false, message: "Not authorized" });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ success: false, message: "Not authorized" });
  }
};

/**
 * Ensures the authenticated user has the 'owner' role.
 */
export const requireOwner = (req, res, next) => {
  if (!req.user || req.user.role !== "owner") {
    return res.status(403).json({
      success: false,
      message: "Forbidden: owner access required",
    });
  }
  next();
};
