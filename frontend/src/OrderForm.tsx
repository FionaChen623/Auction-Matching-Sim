import React, { useState } from 'react';
import { OrderCreate } from './types';

interface OrderFormProps {
  onSubmit: (orderData: OrderCreate) => void;
  isSubmitting: boolean;
}

export default function OrderForm({ onSubmit, isSubmitting }: OrderFormProps) {
  const [accountId, setAccountId] = useState('A001');
  const [symbol, setSymbol] = useState('600519');
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [price, setPrice] = useState(1801);
  const [quantity, setQuantity] = useState(100);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      account_id: accountId,
      symbol,
      side,
      price,
      quantity,
    });
  };

  return (
    <div className="order-form">
      <h2>Submit Order</h2>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Account ID</label>
          <input
            type="text"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            disabled={isSubmitting}
          />
        </div>
        <div className="form-group">
          <label>Symbol</label>
          <input
            type="text"
            list="symbol-options"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            disabled={isSubmitting}
          />
          <datalist id="symbol-options">
            <option value="600519" />
            <option value="000001" />
            <option value="000858" />
            <option value="002594" />
            <option value="300750" />
            <option value="601318" />
            <option value="601888" />
            <option value="603288" />
          </datalist>
        </div>
        <div className="form-group">
          <label>Side</label>
          <select
            value={side}
            onChange={(e) => setSide(e.target.value as 'BUY' | 'SELL')}
            disabled={isSubmitting}
          >
            <option value="BUY">BUY</option>
            <option value="SELL">SELL</option>
          </select>
        </div>
        <div className="form-group">
          <label>Price</label>
          <input
            type="number"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(parseFloat(e.target.value) || 0)}
            disabled={isSubmitting}
          />
        </div>
        <div className="form-group">
          <label>Quantity</label>
          <input
            type="number"
            step="100"
            value={quantity}
            onChange={(e) => setQuantity(parseInt(e.target.value) || 0)}
            disabled={isSubmitting}
          />
        </div>
        <button type="submit" className="submit-btn" disabled={isSubmitting}>
          {isSubmitting ? 'Submitting...' : 'Submit Order'}
        </button>
      </form>
    </div>
  );
}
