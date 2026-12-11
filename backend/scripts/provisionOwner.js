/**
 * Operator script to provision a restaurant owner account safely without
 * exposing role assignment on public signup endpoints.
 *
 * Usage:
 *   node scripts/provisionOwner.js --email owner@example.com [--restaurantId <objectId>]
 */
import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import connectDb from "../config/db.js";
import Restaurant from "../models/restaurant.model.js";
import User from "../models/user.model.js";

function readArg(flag) {
  const index = process.argv.indexOf(flag);
  if (index === -1 || index + 1 >= process.argv.length) return "";
  return process.argv[index + 1].trim();
}

async function run() {
  const email = readArg("--email").toLowerCase();
  const restaurantId = readArg("--restaurantId");

  if (!email) {
    console.error("Usage: node scripts/provisionOwner.js --email <user-email> [--restaurantId <id>]");
    process.exit(1);
  }

  await connectDb(process.env.MONGODB_URL);

  try {
    const user = await User.findOne({ email });
    if (!user) {
      throw new Error(`No user found with email ${email}`);
    }

    if (user.role !== "owner") {
      user.role = "owner";
      await user.save();
    }

    if (restaurantId) {
      if (!mongoose.isValidObjectId(restaurantId)) {
        throw new Error("Invalid --restaurantId");
      }
      const restaurant = await Restaurant.findById(restaurantId);
      if (!restaurant) {
        throw new Error(`Restaurant ${restaurantId} not found`);
      }
      if (restaurant.owner && String(restaurant.owner) !== String(user._id)) {
        throw new Error("Restaurant is already assigned to a different owner");
      }
      restaurant.owner = user._id;
      await restaurant.save();
      console.log(`Assigned restaurant "${restaurant.name}" to owner ${user.email}`);
    } else {
      console.log(`Provisioned owner role for ${user.email}`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error("Owner provisioning failed:", err.message);
  process.exit(1);
});
