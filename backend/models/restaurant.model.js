import mongoose from "mongoose";

const restaurantSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    image: {
      type: String,
      required: true,
    },

    description: {
      type: String,
      default: "",
    },

    cuisine: {
      type: [String],
      required: true,
    },

    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },

    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    deliveryTime: {
      type: Number,
      required: true,
    },

    address: {
      type: String,
      required: true,
    },

    isOpen: {
      type: Boolean,
      default: true,
    },

    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.priceForTwo;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Supports default sort ({ createdAt: -1, _id: 1 })
restaurantSchema.index({ createdAt: -1, _id: 1 });
// Supports filtering open/closed restaurants combined with rating filter/sort
restaurantSchema.index({ isOpen: 1, rating: -1, _id: 1 });
// Supports sorting by rating across all restaurants
restaurantSchema.index({ rating: -1, _id: 1 });
// Supports cuisine array filtering
restaurantSchema.index({ cuisine: 1 });
// Supports deliveryTime sort
restaurantSchema.index({ deliveryTime: 1, _id: 1 });
// Supports owner portal restaurant lookup by owner user ID
restaurantSchema.index({ owner: 1 }, { sparse: true });

const Restaurant = mongoose.model("Restaurant", restaurantSchema);

export default Restaurant;
