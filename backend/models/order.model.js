import mongoose from "mongoose";

const orderItemSchema = new mongoose.Schema(
  {
    food: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Food",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    image: {
      type: String,
      default: "",
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: 99,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    isVeg: {
      type: Boolean,
      default: true,
    },
    lineTotal: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const deliveryAddressSnapshotSchema = new mongoose.Schema(
  {
    label: { type: String, default: "Home" },
    fullName: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, trim: true },
    houseNumber: { type: String, required: true, trim: true },
    street: { type: String, required: true, trim: true },
    landmark: { type: String, default: "", trim: true },
    area: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const deliveryPartnerSnapshotSchema = new mongoose.Schema(
  {
    fullName: { type: String, trim: true, default: "" },
    mobile: { type: String, trim: true, default: "" },
    vehicleType: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const deliveryTimingSchema = new mongoose.Schema(
  {
    assignedAt: { type: Date },
    pickedUpAt: { type: Date },
    deliveredAt: { type: Date },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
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
    restaurantSnapshot: {
      name: { type: String, required: true, trim: true },
      image: { type: String, default: "" },
      address: { type: String, default: "" },
      deliveryTime: { type: Number },
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: "Order must contain at least one item",
      },
    },
    deliveryAddress: {
      type: deliveryAddressSnapshotSchema,
      required: true,
    },
    bill: {
      itemTotal: { type: Number, required: true, min: 0 },
      deliveryFee: { type: Number, required: true, min: 0 },
      platformFee: { type: Number, required: true, min: 0 },
      tax: { type: Number, required: true, min: 0 },
      discount: { type: Number, default: 0, min: 0 },
      grandTotal: { type: Number, required: true, min: 0 },
    },
    payment: {
      method: {
        type: String,
        enum: ["razorpay", "cod"],
        required: true,
      },
      status: {
        type: String,
        enum: ["pending", "paid", "failed", "refunded"],
        default: "pending",
        required: true,
      },
      razorpayOrderId: { type: String, trim: true },
      razorpayPaymentId: { type: String, trim: true },
      razorpaySignature: { type: String, trim: true },
      paidAt: { type: Date },
      failureReason: { type: String, default: "" },
      refundRequired: { type: Boolean, default: false },
    },
    orderStatus: {
      type: String,
      enum: [
        "pending_payment",
        "placed",
        "confirmed",
        "preparing",
        "ready",
        "picked_up",
        "delivered",
        "cancelled",
      ],
      default: "placed",
      required: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      trim: true,
    },
    processedWebhookEventIds: {
      type: [String],
      default: [],
    },
    cancellationReason: {
      type: String,
      default: "",
      trim: true,
    },
    cancelledAt: {
      type: Date,
    },
    deliveryPartner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    deliveryPartnerSnapshot: {
      type: deliveryPartnerSnapshotSchema,
    },
    deliveryTiming: {
      type: deliveryTimingSchema,
    },
    deliveryFeeEarned: {
      type: Number,
      min: 0,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.processedWebhookEventIds;
        if (ret.payment) {
          delete ret.payment.razorpaySignature;
        }
        delete ret.__v;
        return ret;
      },
    },
  }
);

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true });
orderSchema.index({ "payment.razorpayOrderId": 1 }, { sparse: true });
orderSchema.index({ "payment.razorpayPaymentId": 1 }, { unique: true, sparse: true });
orderSchema.index({ restaurant: 1, orderStatus: 1, createdAt: -1 });
orderSchema.index({ orderStatus: 1, deliveryPartner: 1, createdAt: 1 });
orderSchema.index({ deliveryPartner: 1, orderStatus: 1, createdAt: -1 });
orderSchema.index(
  { deliveryPartner: 1 },
  {
    unique: true,
    partialFilterExpression: {
      deliveryPartner: { $type: "objectId" },
      orderStatus: { $in: ["ready", "picked_up"] },
    },
    name: "unique_active_delivery_per_partner",
  }
);

const Order = mongoose.model("Order", orderSchema);

export default Order;
