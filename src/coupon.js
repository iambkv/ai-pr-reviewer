// Coupon codes and the percentage discount they give.
const COUPONS = {
  SAVE10: 10,
  SAVE20: 20,
};

export function getCouponPercent(code) {
  return COUPONS[code];
}

export function applyDiscount(subtotal, percent) {
  return subtotal - subtotal * (percent / 100);
}
