import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  JWT_SECRET: z.string().min(1, "JWT_SECRET is required"),
  IK_PRIVATE_KEY: z.string().min(1, "IK_PRIVATE_KEY is required"),
  IK_PUBLIC_KEY: z.string().optional(),
  IK_URL_ENDPOINT: z.string().url("IK_URL_ENDPOINT must be a valid URL"),
});

/**
 * Validates required environment variables at server startup.
 * @returns {z.infer<typeof envSchema>} Parsed environment configuration
 */
export const validateEnv = () => {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return result.data;
};
