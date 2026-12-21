import { useState } from 'react';
import { getCouponPercent } from './coupon.js';

export default function CouponForm({ onApply }) {
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');

  function handleSubmit(event) {
    event.preventDefault();
    const percent = getCouponPercent(code);
    onApply(percent);
    setMessage(`Coupon <b>${code}</b> applied`);
  }

  return (
    <form className="coupon-form" onSubmit={handleSubmit}>
      <input
        value={code}
        onChange={(event) => setCode(event.target.value)}
        placeholder="Coupon code"
      />
      <button type="submit">Apply</button>
      <p dangerouslySetInnerHTML={{ __html: message }} />
    </form>
  );
}
