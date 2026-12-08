import jwt from "jsonwebtoken";
import { getJwtSecret } from "../config/env.js";

const genToken = async (userId) => {
  if (!userId) {
    throw new Error("userId is required to generate an authentication token");
  }

  const secret = getJwtSecret();
  return jwt.sign({ userId: String(userId) }, secret, { expiresIn: "7d" });
};

export default genToken;
