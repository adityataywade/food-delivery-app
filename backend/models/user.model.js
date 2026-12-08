import mongoose from "mongoose";

function sanitizeUser(_document, returnedObject) {
  delete returnedObject.password;
  delete returnedObject.resetOtp;
  delete returnedObject.otpExpires;
  delete returnedObject.isOtpVerified;
  delete returnedObject.__v;
  return returnedObject;
}

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    password: {
      type: String,
    },
    mobile: {
      type: String,
      required: true,
      trim: true,
    },
    role: {
      type: String,
      enum: ["user", "owner", "deliveryPerson"],
      required: true,
    },
    resetOtp: {
      type: String,
    },
    isOtpVerified: {
      type: Boolean,
      default: false,
    },
    otpExpires: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: sanitizeUser,
    },
    toObject: {
      transform: sanitizeUser,
    },
  }
);

const User = mongoose.model("User", userSchema);

export default User;
