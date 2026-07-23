import React, { useState, useEffect } from 'react';
import { getMarketData } from './api';

interface MarketData {
  symbol: string;
  name: string;
  reference_price: number;
  last_price: number;
  best_bid: number;
  best_ask: number;
  change: number;
  change_pct: number;
}

export default function TickerBar() {
  const [data, setData] = useState<MarketData[]>([]);

  const fetchData = async () => {
    try {
      const marketData = await getMarketData();
      setData(marketData);
    } catch (error) {
      console.error('Failed to fetch market data:', error);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="ticker-bar">
      <div className="ticker-title">Market Watch</div>
      <div className="ticker-items">
        {data.map((item) => (
          <div key={item.symbol} className="ticker-item">
            <div className="ticker-symbol">{item.symbol}</div>
            <div className="ticker-name">{item.name}</div>
            <div className="ticker-price">{item.last_price.toFixed(2)}</div>
            <div
              className={`ticker-change ${item.change >= 0 ? 'up' : 'down'}`}
            >
              {item.change >= 0 ? '+' : ''}
              {item.change.toFixed(2)} ({item.change_pct >= 0 ? '+' : ''}
              {item.change_pct.toFixed(2)}%)
            </div>
            <div className="ticker-book">
              <span className="bid">Bid {item.best_bid.toFixed(2)}</span>
              <span className="ask">Ask {item.best_ask.toFixed(2)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
