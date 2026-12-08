import mongoose from "mongoose";

function sanitizeUser(_document, returnedObject) {
  delete returnedObject.password;
  delete returnedObject.resetOtp;
  delete returnedObject.resetOtpHash;
  delete returnedObject.otpExpires;
  delete returnedObject.otpAttempts;
  delete returnedObject.isOtpVerified;
  delete returnedObject.resetTokenHash;
  delete returnedObject.resetTokenExpires;
  delete returnedObject.firebaseUid;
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
      default: "",
      trim: true,
    },
    role: {
      type: String,
      enum: ["user", "owner", "deliveryPerson"],
      default: "user",
      required: true,
    },
    authProvider: {
      type: String,
      enum: ["local", "google"],
      default: "local",
    },
    firebaseUid: {
      type: String,
      sparse: true,
    },
    resetOtpHash: {
      type: String,
    },
    otpExpires: {
      type: Date,
    },
    otpAttempts: {
      type: Number,
      default: 0,
    },
    resetTokenHash: {
      type: String,
    },
    resetTokenExpires: {
      type: Date,
    },
    isOtpVerified: {
      type: Boolean,
      default: false,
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
