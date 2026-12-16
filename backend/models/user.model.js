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
  if (returnedObject.role !== "deliveryPerson") {
    delete returnedObject.deliveryProfile;
  }
  return returnedObject;
}

const deliveryProfileSchema = new mongoose.Schema(
  {
    isAvailable: {
      type: Boolean,
      default: false,
    },
    vehicleType: {
      type: String,
      enum: ["bike", "scooter", "bicycle", "other", ""],
      default: "",
    },
    vehicleNumber: {
      type: String,
      default: "",
      trim: true,
    },
  },
  { _id: false }
);

const addressSchema = new mongoose.Schema(
  {
    label: {
      type: String,
      enum: ["Home", "Work", "Other"],
      default: "Home",
      required: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    mobile: {
      type: String,
      required: true,
      trim: true,
    },
    houseNumber: {
      type: String,
      required: true,
      trim: true,
    },
    street: {
      type: String,
      required: true,
      trim: true,
    },
    landmark: {
      type: String,
      default: "",
      trim: true,
    },
    area: {
      type: String,
      required: true,
      trim: true,
    },
    city: {
      type: String,
      required: true,
      trim: true,
    },
    state: {
      type: String,
      required: true,
      trim: true,
    },
    pincode: {
      type: String,
      required: true,
      trim: true,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: true },
  }
);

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
    addresses: {
      type: [addressSchema],
      default: [],
    },
    deliveryProfile: {
      type: deliveryProfileSchema,
      default: () => ({
        isAvailable: false,
        vehicleType: "",
        vehicleNumber: "",
      }),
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
