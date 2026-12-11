import mongoose from "mongoose";
import User from "../models/user.model.js";
import { validateAddressPayload } from "../utils/addressValidators.js";

const MAX_SAVED_ADDRESSES = 10;

function formatAddresses(addresses = []) {
  return [...addresses]
    .map((addr) => (typeof addr.toObject === "function" ? addr.toObject() : addr))
    .sort((a, b) => {
      if (Boolean(b.isDefault) !== Boolean(a.isDefault)) {
        return b.isDefault ? 1 : -1;
      }
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });
}

export const getAddresses = async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    return res.status(200).json({
      success: true,
      addresses: formatAddresses(user.addresses),
    });
  } catch (error) {
    return next(error);
  }
};

export const addAddress = async (req, res, next) => {
  try {
    const payload = validateAddressPayload(req.body, { partial: false });

    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (user.addresses.length >= MAX_SAVED_ADDRESSES) {
      return res.status(400).json({
        success: false,
        message: `Maximum of ${MAX_SAVED_ADDRESSES} saved addresses allowed`,
      });
    }

    const shouldBeDefault = user.addresses.length === 0 || Boolean(payload.isDefault);
    if (shouldBeDefault) {
      for (const existing of user.addresses) {
        existing.isDefault = false;
      }
    }

    user.addresses.push({
      ...payload,
      isDefault: shouldBeDefault,
    });

    await user.save();

    const created = user.addresses[user.addresses.length - 1];
    return res.status(201).json({
      success: true,
      message: "Address added successfully",
      address: created,
      addresses: formatAddresses(user.addresses),
    });
  } catch (error) {
    return next(error);
  }
};

export const updateAddress = async (req, res, next) => {
  try {
    const { addressId } = req.params;
    if (!mongoose.isValidObjectId(addressId)) {
      return res.status(400).json({ success: false, message: "Invalid address ID" });
    }

    const updates = validateAddressPayload(req.body, { partial: true });

    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const address = user.addresses.id(addressId);
    if (!address) {
      return res.status(404).json({ success: false, message: "Address not found" });
    }

    const wasDefault = Boolean(address.isDefault);

    if (updates.isDefault === true) {
      for (const item of user.addresses) {
        item.isDefault = String(item._id) === String(address._id);
      }
    }

    for (const [key, value] of Object.entries(updates)) {
      if (key !== "isDefault") {
        address[key] = value;
      }
    }

    if (updates.isDefault === false && wasDefault) {
      if (user.addresses.length === 1) {
        address.isDefault = true;
      } else {
        address.isDefault = false;
        const fallback = user.addresses.find(
          (item) => String(item._id) !== String(address._id)
        );
        if (fallback) fallback.isDefault = true;
      }
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Address updated successfully",
      address,
      addresses: formatAddresses(user.addresses),
    });
  } catch (error) {
    return next(error);
  }
};

export const deleteAddress = async (req, res, next) => {
  try {
    const { addressId } = req.params;
    if (!mongoose.isValidObjectId(addressId)) {
      return res.status(400).json({ success: false, message: "Invalid address ID" });
    }

    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const address = user.addresses.id(addressId);
    if (!address) {
      return res.status(404).json({ success: false, message: "Address not found" });
    }

    const wasDefault = Boolean(address.isDefault);
    address.deleteOne();

    if (wasDefault && user.addresses.length > 0) {
      user.addresses[0].isDefault = true;
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Address deleted successfully",
      addresses: formatAddresses(user.addresses),
    });
  } catch (error) {
    return next(error);
  }
};

export const setDefaultAddress = async (req, res, next) => {
  try {
    const { addressId } = req.params;
    if (!mongoose.isValidObjectId(addressId)) {
      return res.status(400).json({ success: false, message: "Invalid address ID" });
    }

    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const target = user.addresses.id(addressId);
    if (!target) {
      return res.status(404).json({ success: false, message: "Address not found" });
    }

    for (const item of user.addresses) {
      item.isDefault = String(item._id) === String(target._id);
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Default address updated",
      addresses: formatAddresses(user.addresses),
    });
  } catch (error) {
    return next(error);
  }
};
