import { describe, it, expect } from 'vitest';
import { calculateSubtotal, formatPrice } from '../src/cart.js';

describe('cart', () => {
  it('adds up price times quantity', () => {
    const items = [
      { price: 10, quantity: 2 },
      { price: 5.5, quantity: 1 },
    ];
    expect(calculateSubtotal(items)).toBe(25.5);
  });

  it('returns 0 for an empty cart', () => {
    expect(calculateSubtotal([])).toBe(0);
  });

  it('formats prices with two decimals', () => {
    expect(formatPrice(3)).toBe('$3.00');
  });
});
