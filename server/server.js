import "dotenv/config";
import connectDB from "./configs/db.js";
import { validateEnv } from "./configs/env.js";
import app from "./app.js";

const { PORT } = validateEnv();

await connectDB();

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
