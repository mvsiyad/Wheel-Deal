/**
 * Express middleware that validates req.body against a Zod schema.
 * Responds with HTTP 400 and the first validation message on failure.
 * @param {import("zod").ZodSchema} schema
 */
export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    const message = result.error.issues
      .map((issue) => issue.message)
      .join(", ");
    return res.status(400).json({ success: false, message });
  }
  req.body = result.data;
  next();
};
