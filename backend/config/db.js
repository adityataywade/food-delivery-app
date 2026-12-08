import mongoose from "mongoose";

const connectDb = async (mongoUri = process.env.MONGODB_URL) => {
  const uri = typeof mongoUri === "string" ? mongoUri.trim() : "";
  if (!uri) {
    throw new Error("MONGODB_URL is required to connect to MongoDB");
  }

  try {
    await mongoose.connect(uri);
    console.log("Db Connected");
  } catch (error) {
    console.error("Database connection failed:", error.message);
    throw error;
  }
};

export default connectDb;
