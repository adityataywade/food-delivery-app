function readNumberEnv(name, fallback, { min = 0 } = {}) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min) {
    return fallback;
  }
  return num;
}

export function roundCurrency(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function getPricingConfig() {
  return Object.freeze({
    deliveryFee: readNumberEnv("DELIVERY_FEE", 30, { min: 0 }),
    freeDeliveryThreshold: readNumberEnv("FREE_DELIVERY_THRESHOLD", 499, { min: 0 }),
    platformFee: readNumberEnv("PLATFORM_FEE", 5, { min: 0 }),
    gstRate: readNumberEnv("GST_RATE", 0.05, { min: 0 }),
    codMaxAmount: readNumberEnv("COD_MAX_AMOUNT", 5000, { min: 0 }),
    deliveryPartnerPayout: readNumberEnv("DELIVERY_PARTNER_PAYOUT", 30, { min: 0 }),
  });
}

export function getDeliveryPartnerPayout() {
  return roundCurrency(getPricingConfig().deliveryPartnerPayout);
}

export function calculateOrderBill(itemTotal, { discount = 0 } = {}) {
  const cfg = getPricingConfig();
  const safeItemTotal = roundCurrency(Math.max(0, Number(itemTotal) || 0));
  const deliveryFee =
    safeItemTotal === 0 || safeItemTotal >= cfg.freeDeliveryThreshold
      ? 0
      : roundCurrency(cfg.deliveryFee);
  const platformFee = safeItemTotal === 0 ? 0 : roundCurrency(cfg.platformFee);
  const tax = roundCurrency(safeItemTotal * cfg.gstRate);
  const safeDiscount = roundCurrency(Math.max(0, Math.min(Number(discount) || 0, safeItemTotal)));
  const grandTotal = roundCurrency(
    Math.max(0, safeItemTotal + deliveryFee + platformFee + tax - safeDiscount)
  );

  return {
    itemTotal: safeItemTotal,
    deliveryFee,
    platformFee,
    tax,
    discount: safeDiscount,
    grandTotal,
  };
}

export function isCodEligible(grandTotal) {
  const cfg = getPricingConfig();
  return Number(grandTotal) > 0 && Number(grandTotal) <= cfg.codMaxAmount;
}
