export interface Order {
  order_id: string;
  account_id: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  price: number;
  quantity: number;
  status: string;
  created_at: string;
}

export interface OrderEvent {
  event_id: number;
  order_id: string;
  step: number;
  node: string;
  event_type: string;
  status: string;
  message: string;
  created_at: string;
}

export interface OrderCreate {
  account_id: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  price: number;
  quantity: number;
}

export type NodeStatus = 'waiting' | 'processing' | 'passed' | 'rejected' | 'finished';

export const NODE_LABELS: Record<string, string> = {
  Client: 'Client',
  'API Gateway': 'API Gateway',
  OMS: 'OMS',
  'Risk Engine': 'Risk Engine',
  'Redis Queue': 'Redis Queue',
  'Counter Processor': 'Counter Processor',
  'Exchange Simulator': 'Exchange Simulator',
  'Execution Report': 'Execution Report',
};

export const NODE_DESCRIPTIONS: Record<string, string> = {
  Client: 'The investor trading terminal. Buy/sell orders are submitted here with symbol, side, price, and quantity.',
  'API Gateway': 'Receives client requests, performs authentication and basic format validation, then forwards the order to OMS.',
  OMS: 'Order Management System. Creates the order record, assigns a unique order ID, and initiates the order lifecycle tracking.',
  'Risk Engine': 'Checks account validity, cash/position sufficiency, price within limit-up/limit-down range, and quantity multiple of 100. Rejects the order if any check fails.',
  'Redis Queue': 'Orders are queued in a Redis list to ensure FIFO processing, smoothing bursts and enabling async counter handling.',
  'Counter Processor': 'Dequeues orders from Redis, performs pre-trade formatting, and pushes them to the exchange simulator.',
  'Exchange Simulator': 'Simulates the exchange matching engine. Supports both continuous and call auctions, matching by price priority then time priority.',
  'Execution Report': 'Returns the final order status (Filled, Partially Filled, Queued, Rejected, Cancelled) back to the client, closing the loop.',
};
