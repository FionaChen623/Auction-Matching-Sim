import React from 'react';

interface OrderBookEntry {
    price: number;
    quantity: number;
    order_id: string;
}

interface OrderBookData {
    bids: OrderBookEntry[];
    asks: OrderBookEntry[];
    best_bid: number;
    best_ask: number;
}

interface OrderBookProps {
    data: OrderBookData;
    symbol?: string;
}

export default function OrderBook({ data, symbol = '' }: OrderBookProps) {
    return (
        <div className="order-book">
            <h3>Order Book {symbol && <span style={{ color: '#2a5298', fontSize: '12px' }}>({symbol})</span>}</h3>
            <div className="book-header">
                <div className="price-label">Price</div>
                <div className="quantity-label">Quantity</div>
            </div>
            
            <div className="asks-section">
                {data.asks.slice(0, 10).map((ask, index) => (
                    <div key={`ask-${index}`} className="book-row ask">
                        <div className="price">{ask.price.toFixed(2)}</div>
                        <div className="quantity">{ask.quantity}</div>
                    </div>
                ))}
            </div>
            
            <div className="book-spread">
                <div className="spread-bid">
                    <span className="spread-label">BID</span>
                    <span className="spread-price">{data.best_bid.toFixed(2)}</span>
                </div>
                <div className="spread-ask">
                    <span className="spread-label">ASK</span>
                    <span className="spread-price">{data.best_ask.toFixed(2)}</span>
                </div>
            </div>
            
            <div className="bids-section">
                {data.bids.slice(0, 10).map((bid, index) => (
                    <div key={`bid-${index}`} className="book-row bid">
                        <div className="price">{bid.price.toFixed(2)}</div>
                        <div className="quantity">{bid.quantity}</div>
                    </div>
                ))}
            </div>
            
            {data.bids.length === 0 && data.asks.length === 0 && (
                <div className="empty-book">No orders in book</div>
            )}
        </div>
    );
}
