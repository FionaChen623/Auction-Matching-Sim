import { Order, OrderEvent, OrderCreate } from './types';

const API_BASE = '/api';

export async function submitOrder(orderData: OrderCreate): Promise<Order> {
  const response = await fetch(`${API_BASE}/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(orderData),
  });
  if (!response.ok) {
    throw new Error('Failed to submit order');
  }
  return response.json();
}

export async function getOrder(orderId: string): Promise<Order> {
  const response = await fetch(`${API_BASE}/orders/${orderId}`);
  if (!response.ok) {
    throw new Error('Order not found');
  }
  return response.json();
}

export async function getOrderEvents(orderId: string): Promise<OrderEvent[]> {
  const response = await fetch(`${API_BASE}/orders/${orderId}/events`);
  if (!response.ok) {
    throw new Error('Failed to get order events');
  }
  return response.json();
}

export async function resetDemo(): Promise<void> {
  await fetch(`${API_BASE}/reset`, {
    method: 'POST',
  });
}

export async function getOrderBook(symbol: string = '600519'): Promise<any> {
  const response = await fetch(`${API_BASE}/order-book?symbol=${symbol}`);
  if (!response.ok) {
    throw new Error('Failed to get order book');
  }
  return response.json();
}

export async function getTrades(symbol: string = '600519', limit: number = 50): Promise<any[]> {
  const response = await fetch(`${API_BASE}/trades?symbol=${symbol}&limit=${limit}`);
  if (!response.ok) {
    throw new Error('Failed to get trades');
  }
  return response.json();
}

export async function getQueue(symbol: string = '600519'): Promise<any> {
  const response = await fetch(`${API_BASE}/queue?symbol=${symbol}`);
  if (!response.ok) {
    throw new Error('Failed to get queue');
  }
  return response.json();
}

export async function getAdminAccounts(): Promise<any[]> {
  const response = await fetch(`${API_BASE}/admin/accounts`);
  if (!response.ok) {
    throw new Error('Failed to get accounts');
  }
  return response.json();
}

export async function getAdminAccount(accountId: string): Promise<any> {
  const response = await fetch(`${API_BASE}/admin/accounts/${accountId}`);
  if (!response.ok) {
    throw new Error('Failed to get account');
  }
  return response.json();
}

export async function getAdminSymbols(): Promise<any[]> {
  const response = await fetch(`${API_BASE}/admin/symbols`);
  if (!response.ok) {
    throw new Error('Failed to get symbols');
  }
  return response.json();
}

export async function getAuctionMode(): Promise<{ mode: string }> {
  const response = await fetch(`${API_BASE}/auction-mode`);
  if (!response.ok) {
    throw new Error('Failed to get auction mode');
  }
  return response.json();
}

export async function setAuctionMode(mode: string): Promise<void> {
  const response = await fetch(`${API_BASE}/auction-mode?mode=${mode}`, {
    method: 'POST',
  });
  if (!response.ok) {
    throw new Error('Failed to set auction mode');
  }
}

export async function callAuction(symbol: string): Promise<any> {
  const response = await fetch(`${API_BASE}/call-auction?symbol=${symbol}`, {
    method: 'POST',
  });
  if (!response.ok) {
    throw new Error('Failed to execute call auction');
  }
  return response.json();
}

export async function cancelOrder(orderId: string): Promise<any> {
  const response = await fetch(`${API_BASE}/orders/${orderId}/cancel`, {
    method: 'POST',
  });
  if (!response.ok) {
    throw new Error('Failed to cancel order');
  }
  return response.json();
}

export async function getMarketData(): Promise<any[]> {
  const response = await fetch(`${API_BASE}/market-data`);
  if (!response.ok) {
    throw new Error('Failed to get market data');
  }
  return response.json();
}
