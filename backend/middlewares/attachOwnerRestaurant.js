import Restaurant from "../models/restaurant.model.js";

/**
 * Loads the single restaurant owned by req.userId.
 * Never trusts client-supplied restaurant IDs.
 */
const attachOwnerRestaurant = async (req, res, next) => {
  try {
    const restaurant = await Restaurant.findOne({ owner: req.userId });
    if (!restaurant) {
      return res.status(404).json({
        success: false,
        code: "OWNER_RESTAURANT_NOT_FOUND",
        message: "No restaurant is currently assigned to your owner account",
      });
    }

    req.ownerRestaurant = restaurant;
    return next();
  } catch (error) {
    return next(error);
  }
};

export default attachOwnerRestaurant;
