import React, { useState, useEffect, useCallback } from 'react';
import { Order, OrderEvent, OrderCreate, NodeStatus, NODE_LABELS, NODE_DESCRIPTIONS } from './types';
import { submitOrder, getOrderEvents, resetDemo, getOrderBook, getTrades, getQueue, getAuctionMode, setAuctionMode, callAuction, cancelOrder } from './api';
import FlowCanvas from './FlowCanvas';
import OrderForm from './OrderForm';
import EventLog from './EventLog';
import OrderBook from './OrderBook';
import TradeHistory from './TradeHistory';
import QueueList from './QueueList';
import AdminConsole from './AdminConsole';
import TickerBar from './TickerBar';

const INITIAL_NODES: Record<string, NodeStatus> = {
  Client: 'waiting',
  'API Gateway': 'waiting',
  OMS: 'waiting',
  'Risk Engine': 'waiting',
  'Redis Queue': 'waiting',
  'Counter Processor': 'waiting',
  'Exchange Simulator': 'waiting',
  'Execution Report': 'waiting',
};

function getNodeStatusFromEvent(event: OrderEvent): { node: string; status: NodeStatus } | null {
  const statusMap: Record<string, NodeStatus> = {
    'CLIENT_SUBMITTED': 'processing',
    'GATEWAY_RECEIVED': 'processing',
    'OMS_CREATED': 'processing',
    'RISK_CHECKING': 'processing',
    'RISK_PASSED': 'passed',
    'RISK_REJECTED': 'rejected',
    'QUEUED_IN_REDIS': 'processing',
    'COUNTER_PROCESSING': 'processing',
    'EXCHANGE_MATCHING': 'processing',
    'FILLED': 'passed',
    'PARTIALLY_FILLED': 'passed',
    'QUEUED_IN_BOOK': 'processing',
    'EXCHANGE_REJECTED': 'rejected',
    'EXECUTION_REPORT_RETURNED': 'finished',
  };

  const eventTypeToStatus: Record<string, NodeStatus> = {
    'ORDER_SUBMITTED': 'processing',
    'REQUEST_RECEIVED': 'processing',
    'ORDER_CREATED': 'passed',
    'RISK_CHECKING': 'processing',
    'RISK_PASSED': 'passed',
    'RISK_REJECTED': 'rejected',
    'ORDER_QUEUED': 'passed',
    'COUNTER_PROCESSING': 'processing',
    'EXCHANGE_MATCHING': 'processing',
    'TRADE_EXECUTED': 'passed',
    'ORDER_FILLED': 'passed',
    'ORDER_PARTIAL_FILLED': 'passed',
    'ORDER_REJECTED': 'rejected',
    'REPORT_RETURNED': 'finished',
  };

  const status = eventTypeToStatus[event.event_type];
  if (status) {
    return { node: event.node, status };
  }
  return null;
}

export default function App() {
  const [currentView, setCurrentView] = useState<'visualizer' | 'admin'>('visualizer');
  const [currentOrder, setCurrentOrder] = useState<Order | null>(null);
  const [events, setEvents] = useState<OrderEvent[]>([]);
  const [nodeStatuses, setNodeStatuses] = useState<Record<string, NodeStatus>>(INITIAL_NODES);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isReplaying, setIsReplaying] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [websocket, setWebsocket] = useState<WebSocket | null>(null);
  const [currentSymbol, setCurrentSymbol] = useState('600519');
  const [orderBook, setOrderBook] = useState({ bids: [], asks: [], best_bid: 0, best_ask: 0 });
  const [trades, setTrades] = useState<any[]>([]);
  const [queueStats, setQueueStats] = useState({ bid_count: 0, ask_count: 0, total_count: 0 });
  const [auctionMode, setAuctionModeState] = useState<string>('continuous');
  const [auctionResult, setAuctionResult] = useState<string | null>(null);
  const [isCallingAuction, setIsCallingAuction] = useState(false);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);

  useEffect(() => {
    const ws = new WebSocket('ws://localhost:8000/ws');
    ws.onopen = () => {
      console.log('WebSocket connected');
    };
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'order_event') {
        const orderEvent = data.data as OrderEvent;
        setEvents((prev) => [...prev, orderEvent]);
        const nodeStatus = getNodeStatusFromEvent(orderEvent);
        if (nodeStatus) {
          setNodeStatuses((prev) => ({
            ...prev,
            [nodeStatus.node]: nodeStatus.status,
          }));
        }
        // Update current order status if this event belongs to it
        setCurrentOrder((prev) => {
          if (prev && prev.order_id === orderEvent.order_id) {
            return { ...prev, status: orderEvent.status };
          }
          return prev;
        });
        refreshMarketData();
      }
    };
    ws.onclose = () => {
      console.log('WebSocket disconnected');
    };
    setWebsocket(ws);
    return () => {
      ws.close();
    };
  }, []);

  const refreshMarketData = useCallback(async () => {
    try {
      const [book, tradeList, queue] = await Promise.all([
        getOrderBook(currentSymbol),
        getTrades(currentSymbol, 50),
        getQueue(currentSymbol),
      ]);
      setOrderBook(book);
      setTrades(tradeList);
      setQueueStats(queue);
    } catch (error) {
      console.error('Failed to refresh market data:', error);
    }
  }, [currentSymbol]);

  useEffect(() => {
    refreshMarketData();
    getAuctionMode().then(res => setAuctionModeState(res.mode)).catch(() => {});
    const interval = setInterval(refreshMarketData, 2000);
    return () => clearInterval(interval);
  }, [refreshMarketData]);

  const handleModeChange = useCallback(async (mode: string) => {
    try {
      await setAuctionMode(mode);
      setAuctionModeState(mode);
      setAuctionResult(null);
    } catch (error) {
      console.error('Failed to set auction mode:', error);
    }
  }, []);

  const handleCallAuction = useCallback(async () => {
    if (isCallingAuction) return;
    setIsCallingAuction(true);
    try {
      const result = await callAuction(currentSymbol);
      setAuctionResult(result.message);
      await refreshMarketData();
    } catch (error) {
      console.error('Failed to execute call auction:', error);
      setAuctionResult('Call auction execution failed');
    } finally {
      setIsCallingAuction(false);
    }
  }, [currentSymbol, isCallingAuction, refreshMarketData]);

  const handleCancelOrder = useCallback(async () => {
    if (!currentOrder || isCancelling) return;
    setIsCancelling(true);
    try {
      await cancelOrder(currentOrder.order_id);
      await refreshMarketData();
    } catch (error) {
      console.error('Failed to cancel order:', error);
    } finally {
      setIsCancelling(false);
    }
  }, [currentOrder, isCancelling, refreshMarketData]);

  const handleSubmitOrder = useCallback(async (orderData: OrderCreate) => {
    setIsSubmitting(true);
    setEvents([]);
    setNodeStatuses(INITIAL_NODES);

    try {
      const order = await submitOrder(orderData);
      setCurrentOrder(order);
      if (order.symbol) {
        setCurrentSymbol(order.symbol);
      }
      
      if (order.status.includes('REJECTED')) {
        const orderEvents = await getOrderEvents(order.order_id);
        setEvents(orderEvents);
      }
    } catch (error) {
      console.error('Failed to submit order:', error);
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  const handleReplay = useCallback(async () => {
    if (!currentOrder || isReplaying) return;

    setIsReplaying(true);
    setEvents([]);
    setNodeStatuses(INITIAL_NODES);

    try {
      const orderEvents = await getOrderEvents(currentOrder.order_id);

      for (let i = 0; i < orderEvents.length; i++) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        const event = orderEvents[i];
        setEvents((prev) => [...prev, event]);
        const nodeStatus = getNodeStatusFromEvent(event);
        if (nodeStatus) {
          setNodeStatuses((prev) => ({
            ...prev,
            [nodeStatus.node]: nodeStatus.status,
          }));
        }
      }
    } catch (error) {
      console.error('Failed to replay order:', error);
    } finally {
      setIsReplaying(false);
    }
  }, [currentOrder, isReplaying]);

  const handleReset = useCallback(async () => {
    try {
      await resetDemo();
      setCurrentOrder(null);
      setEvents([]);
      setNodeStatuses(INITIAL_NODES);
      setCurrentSymbol('600519');
    } catch (error) {
      console.error('Failed to reset:', error);
    }
  }, []);

  return (
    <div className="app-container">
      <header className="header">
        <div className="header-left">
          <h1>Brokerage Order Flow Visualizer</h1>
        </div>
        <nav className="nav-tabs">
          <button
            className={`nav-tab ${currentView === 'visualizer' ? 'active' : ''}`}
            onClick={() => setCurrentView('visualizer')}
          >
            Order Flow Visualizer
          </button>
          <button
            className={`nav-tab ${currentView === 'admin' ? 'active' : ''}`}
            onClick={() => setCurrentView('admin')}
          >
            Data Console
          </button>
        </nav>
      </header>
      {currentView === 'visualizer' ? (
        <main className="main-content">
        <TickerBar />
        <div className="middle-section">
          <div className="left-panel">
            <OrderForm onSubmit={handleSubmitOrder} isSubmitting={isSubmitting} />
            <div className="order-info">
              <h3>Order Info</h3>
              {currentOrder ? (
                <>
                  <div className="order-details">
                    <div>
                      <strong>Order ID:</strong> {currentOrder.order_id}
                    </div>
                    <div>
                      <strong>Account:</strong> {currentOrder.account_id}
                    </div>
                    <div>
                      <strong>Symbol:</strong> {currentOrder.symbol}
                    </div>
                    <div>
                      <strong>Side:</strong> {currentOrder.side}
                    </div>
                    <div>
                      <strong>Price:</strong> {currentOrder.price.toFixed(2)}
                    </div>
                    <div>
                      <strong>Quantity:</strong> {currentOrder.quantity}
                    </div>
                    <div>
                      <strong>Status:</strong>{' '}
                      <span
                        className={`status-badge ${
                          currentOrder.status === 'FILLED'
                            ? 'filled'
                            : currentOrder.status.includes('REJECTED')
                            ? 'rejected'
                            : currentOrder.status === 'PARTIALLY_FILLED'
                            ? 'filled'
                            : currentOrder.status === 'QUEUED_IN_BOOK'
                            ? 'pending'
                            : 'pending'
                        }`}
                      >
                        {currentOrder.status}
                      </span>
                    </div>
                    {currentOrder.status.includes('REJECTED') && (
                      <div style={{ color: '#e74c3c', marginTop: '8px', fontSize: '12px' }}>
                        <strong>Reject Reason:</strong>{' '}
                        {events.find(e => e.event_type === 'RISK_REJECTED')?.message || 'Unknown reason'}
                      </div>
                    )}
                  </div>
                  <button
                    className="replay-btn"
                    onClick={handleReplay}
                    disabled={isReplaying || isSubmitting}
                  >
                    {isReplaying ? 'Replaying...' : 'Replay'}
                  </button>
                  {currentOrder && !currentOrder.status.includes('REJECTED') && !currentOrder.status.includes('FILLED') && !currentOrder.status.includes('CANCELLED') && (
                    <button
                      className="cancel-btn"
                      onClick={handleCancelOrder}
                      disabled={isCancelling}
                      style={{ marginTop: '8px' }}
                    >
                      {isCancelling ? 'Cancelling...' : 'Cancel Order'}
                    </button>
                  )}
                </>
              ) : (
                <div style={{ color: '#999', fontSize: '12px' }}>
                  No order submitted yet
                </div>
              )}
              <button className="reset-btn" onClick={handleReset}>
                Reset Demo
              </button>
            </div>
            <QueueList stats={queueStats} />
          </div>
          <div className="center-panel" style={{ position: 'relative' }}>
            <FlowCanvas nodeStatuses={nodeStatuses} onNodeSelect={setSelectedNode} />
            {selectedNode && (
              <div
                style={{
                  position: 'absolute',
                  top: '16px',
                  right: '16px',
                  width: '260px',
                  background: 'white',
                  borderRadius: '8px',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.15)',
                  padding: '16px',
                  zIndex: 10,
                  border: '1px solid #e0e0e0',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '10px',
                  }}
                >
                  <h3
                    style={{
                      margin: 0,
                      fontSize: '15px',
                      fontWeight: 700,
                      color: '#2a5298',
                    }}
                  >
                    {NODE_LABELS[selectedNode]}
                  </h3>
                  <button
                    onClick={() => setSelectedNode(null)}
                    style={{
                      background: 'none',
                      border: 'none',
                      fontSize: '18px',
                      cursor: 'pointer',
                      color: '#999',
                      lineHeight: 1,
                      padding: '0 4px',
                    }}
                    aria-label="Close"
                  >
                    ×
                  </button>
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: '13px',
                    lineHeight: 1.6,
                    color: '#555',
                  }}
                >
                  {NODE_DESCRIPTIONS[selectedNode]}
                </p>
              </div>
            )}
          </div>
          <div className="right-panel">
            <div className="right-top">
              <OrderBook data={orderBook} symbol={currentSymbol} />
            </div>
            <div className="right-bottom">
              <TradeHistory trades={trades} />
            </div>
          </div>
        </div>
        <div className="auction-bar">
          <div className="auction-mode-switch">
            <span className="auction-label">Auction Mode:</span>
            <button
              className={`auction-mode-btn ${auctionMode === 'continuous' ? 'active' : ''}`}
              onClick={() => handleModeChange('continuous')}
            >
              Continuous Auction
            </button>
            <button
              className={`auction-mode-btn ${auctionMode === 'call' ? 'active' : ''}`}
              onClick={() => handleModeChange('call')}
            >
              Call Auction
            </button>
          </div>
          {auctionMode === 'call' && (
            <div className="auction-actions">
              <button
                className="call-auction-btn"
                onClick={handleCallAuction}
                disabled={isCallingAuction}
              >
                {isCallingAuction ? 'Matching...' : 'Execute Call Auction'}
              </button>
              {auctionResult && (
                <span className="auction-result">{auctionResult}</span>
              )}
            </div>
          )}
        </div>
        <div className="bottom-panel">
          <EventLog events={events} />
        </div>
      </main>
      ) : (
        <AdminConsole />
      )}
    </div>
  );
}
