import React from 'react';

interface QueueStats {
    bid_count: number;
    ask_count: number;
    total_count: number;
}

interface QueueListProps {
    stats: QueueStats;
}

export default function QueueList({ stats }: QueueListProps) {
    return (
        <div className="queue-list">
            <h3>Queue Status</h3>
            <div className="queue-stats">
                <div className="queue-item bid">
                    <div className="queue-label">Buy Orders</div>
                    <div className="queue-count">{stats.bid_count}</div>
                </div>
                <div className="queue-item ask">
                    <div className="queue-label">Sell Orders</div>
                    <div className="queue-count">{stats.ask_count}</div>
                </div>
                <div className="queue-item total">
                    <div className="queue-label">Total</div>
                    <div className="queue-count">{stats.total_count}</div>
                </div>
            </div>
            
            <div className="queue-progress">
                <div className="progress-bar">
                    <div 
                        className="progress-bid" 
                        style={{ width: `${stats.total_count > 0 ? (stats.bid_count / stats.total_count) * 100 : 0}%` }}
                    ></div>
                    <div 
                        className="progress-ask" 
                        style={{ width: `${stats.total_count > 0 ? (stats.ask_count / stats.total_count) * 100 : 0}%` }}
                    ></div>
                </div>
                <div className="progress-labels">
                    <span>BUY</span>
                    <span>SELL</span>
                </div>
            </div>
        </div>
    );
}
