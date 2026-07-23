import React from 'react';

interface Trade {
    price: number;
    quantity: number;
    buy_order_id: string;
    sell_order_id: string;
}

interface TradeHistoryProps {
    trades: Trade[];
}

export default function TradeHistory({ trades }: TradeHistoryProps) {
    return (
        <div className="trade-history">
            <h3>Trade History</h3>
            <div className="trade-header">
                <div className="trade-price">Price</div>
                <div className="trade-qty">Qty</div>
                <div className="trade-buy">Buy</div>
                <div className="trade-sell">Sell</div>
            </div>
            
            <div className="trade-list">
                {trades.slice().reverse().map((trade, index) => (
                    <div key={`trade-${index}`} className="trade-item">
                        <div className="trade-price">{trade.price.toFixed(2)}</div>
                        <div className="trade-qty">{trade.quantity}</div>
                        <div className="trade-buy">{trade.buy_order_id}</div>
                        <div className="trade-sell">{trade.sell_order_id}</div>
                    </div>
                ))}
            </div>
            
            {trades.length === 0 && (
                <div className="empty-trades">No trades yet</div>
            )}
        </div>
    );
}
