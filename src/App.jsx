import { useState } from 'react';
import { calculateSubtotal, formatPrice } from './cart.js';
import { applyDiscount } from './coupon.js';
import CouponForm from './CouponForm.jsx';

const initialItems = [
  { id: 1, name: 'Notebook', price: 4.5, quantity: 2 },
  { id: 2, name: 'Pen set', price: 7.25, quantity: 1 },
  { id: 3, name: 'Desk lamp', price: 24.99, quantity: 1 },
];

export default function App() {
  const [items, setItems] = useState(initialItems);
  const [discountPercent, setDiscountPercent] = useState(0);

  function changeQuantity(id, change) {
    setItems((current) =>
      current.map((item) =>
        item.id === id
          ? { ...item, quantity: Math.max(0, item.quantity + change) }
          : item
      )
    );
  }

  const subtotal = calculateSubtotal(items);
  const total = applyDiscount(subtotal, discountPercent);

  return (
    <main className="app">
      <h1>Mini Cart</h1>
      <ul className="cart-list">
        {items.map((item) => (
          <li key={item.id}>
            <span>
              {item.name} ({formatPrice(item.price)})
            </span>
            <span className="quantity">
              <button onClick={() => changeQuantity(item.id, -1)}>-</button>
              {item.quantity}
              <button onClick={() => changeQuantity(item.id, 1)}>+</button>
            </span>
          </li>
        ))}
      </ul>
      <p>Subtotal: {formatPrice(subtotal)}</p>
      <CouponForm onApply={setDiscountPercent} />
      <p className="total">Total: {formatPrice(total)}</p>
    </main>
  );
}
