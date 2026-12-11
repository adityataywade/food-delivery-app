import AppError from "./AppError.js";

export const MAX_ITEM_QUANTITY = 99;

export function parseCartQuantity(value, { required = true } = {}) {
  if (value === undefined || value === null || value === "") {
    if (!required) return 1;
    throw new AppError("Quantity is required", 400);
  }

  if (typeof value !== "number" && typeof value !== "string") {
    throw new AppError("Quantity must be an integer between 1 and 99", 400);
  }

  const parsed = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_ITEM_QUANTITY) {
    throw new AppError(
      `Quantity must be an integer between 1 and ${MAX_ITEM_QUANTITY}`,
      400
    );
  }

  return parsed;
}

export function formatPopulatedCart(cartDoc) {
  if (!cartDoc) {
    return {
      restaurant: null,
      items: [],
      subtotal: 0,
      itemCount: 0,
      updatedAt: null,
    };
  }

  const restaurantObj =
    cartDoc.restaurant && typeof cartDoc.restaurant === "object" && cartDoc.restaurant._id
      ? {
          _id: String(cartDoc.restaurant._id),
          name: cartDoc.restaurant.name,
          image: cartDoc.restaurant.image,
          address: cartDoc.restaurant.address,
          deliveryTime: cartDoc.restaurant.deliveryTime,
          isOpen: cartDoc.restaurant.isOpen !== false,
        }
      : null;

  const validItems = [];
  let staleDetected = false;

  for (const entry of cartDoc.items || []) {
    const food = entry?.food;
    if (!food || typeof food !== "object" || !food._id) {
      staleDetected = true;
      continue;
    }
    if (!food.isAvailable) {
      staleDetected = true;
      continue;
    }
    if (restaurantObj && String(food.restaurant) !== restaurantObj._id) {
      staleDetected = true;
      continue;
    }

    const price = Number(food.price);
    const quantity = Number(entry.quantity);
    if (!Number.isFinite(price) || price < 0 || !Number.isInteger(quantity) || quantity < 1) {
      staleDetected = true;
      continue;
    }

    validItems.push({
      foodId: String(food._id),
      name: food.name,
      image: food.image,
      price,
      quantity,
      isVeg: Boolean(food.isVeg),
      isAvailable: Boolean(food.isAvailable),
      category: food.category || "",
      restaurantId: restaurantObj ? restaurantObj._id : String(food.restaurant),
      restaurantName: restaurantObj ? restaurantObj.name : "",
      lineTotal: price * quantity,
    });
  }

  const subtotal = validItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const itemCount = validItems.reduce((sum, item) => sum + item.quantity, 0);

  return {
    staleDetected,
    cart: {
      restaurant: validItems.length > 0 ? restaurantObj : null,
      items: validItems,
      subtotal,
      itemCount,
      updatedAt: cartDoc.updatedAt || null,
    },
  };
}
