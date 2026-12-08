import mongoose from "mongoose";

const foodSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    image: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    category: {
      type: String,
      default: "",
      trim: true,
    },
    isVeg: {
      type: Boolean,
      default: true,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    restaurant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Restaurant",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Enforces unique food names per restaurant and accelerates restaurant equality lookups
foodSchema.index({ restaurant: 1, name: 1 }, { unique: true });
// Supports filtered menu queries (restaurant + available + category + veg + price sort)
foodSchema.index({ restaurant: 1, isAvailable: 1, category: 1, isVeg: 1, price: 1 });

const Food = mongoose.model("Food", foodSchema);

export default Food;
