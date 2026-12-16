import mongoose from "mongoose";

const ownerReplySchema = new mongoose.Schema(
  {
    comment: {
      type: String,
      default: "",
      trim: true,
      maxlength: 600,
    },
    repliedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    repliedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const reviewSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    restaurant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Restaurant",
      required: true,
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    authorName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: {
        validator: Number.isInteger,
        message: "Rating must be an integer between 1 and 5",
      },
    },
    comment: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1000,
    },
    ownerReply: {
      type: ownerReplySchema,
      default: () => ({
        comment: "",
        repliedBy: null,
        repliedAt: null,
      }),
    },
    editedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Enforces one review per delivered order atomically at the database layer
reviewSchema.index({ order: 1 }, { unique: true });
// Supports paginated newest-first restaurant reviews & summary aggregations
reviewSchema.index({ restaurant: 1, createdAt: -1 });
// Supports filtered star-rating queries & distribution pipelines on a restaurant
reviewSchema.index({ restaurant: 1, rating: 1, createdAt: -1 });
// Supports customer review history scoped by user
reviewSchema.index({ user: 1, createdAt: -1 });

const Review = mongoose.model("Review", reviewSchema);

export default Review;
