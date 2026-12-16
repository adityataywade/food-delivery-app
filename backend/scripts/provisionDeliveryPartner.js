/**
 * Operator script to provision a delivery partner account safely without
 * exposing role assignment on public signup endpoints.
 *
 * Usage:
 *   node scripts/provisionDeliveryPartner.js --email partner@example.com [--vehicleType bike] [--vehicleNumber MH27AB1234]
 */
import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import connectDb from "../config/db.js";
import User from "../models/user.model.js";

const ALLOWED_VEHICLE_TYPES = new Set(["bike", "scooter", "bicycle", "other"]);

function readArg(flag) {
  const index = process.argv.indexOf(flag);
  if (index === -1 || index + 1 >= process.argv.length) return "";
  return process.argv[index + 1].trim();
}

async function run() {
  const email = readArg("--email").toLowerCase();
  const vehicleType = readArg("--vehicleType").toLowerCase();
  const vehicleNumber = readArg("--vehicleNumber").toUpperCase();

  if (!email) {
    console.error(
      "Usage: node scripts/provisionDeliveryPartner.js --email <user-email> [--vehicleType bike|scooter|bicycle|other] [--vehicleNumber <plate>]"
    );
    process.exit(1);
  }

  if (vehicleType && !ALLOWED_VEHICLE_TYPES.has(vehicleType)) {
    console.error(
      `Invalid --vehicleType "${vehicleType}". Allowed values: bike, scooter, bicycle, other`
    );
    process.exit(1);
  }

  await connectDb(process.env.MONGODB_URL);

  try {
    const user = await User.findOne({ email });
    if (!user) {
      throw new Error(`No user found with email ${email}`);
    }

    user.role = "deliveryPerson";
    user.deliveryProfile = {
      isAvailable: Boolean(user.deliveryProfile?.isAvailable),
      vehicleType: vehicleType || user.deliveryProfile?.vehicleType || "",
      vehicleNumber: vehicleNumber || user.deliveryProfile?.vehicleNumber || "",
    };

    await user.save();
    console.log(
      `Provisioned deliveryPerson role for ${user.email} (isAvailable=${user.deliveryProfile.isAvailable})`
    );
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error("Delivery partner provisioning failed:", err.message);
  process.exit(1);
});
