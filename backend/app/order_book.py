import json
from typing import List, Tuple, Optional

import redis

redis_client = redis.Redis(host='localhost', port=6379, decode_responses=True)


def get_order_book(symbol: str = '600519'):
    bids_key = f'orderbook:{symbol}:bids'
    asks_key = f'orderbook:{symbol}:asks'
    trades_key = f'orderbook:{symbol}:trades'
    
    bids = redis_client.zrange(bids_key, 0, -1, withscores=True)
    asks = redis_client.zrange(asks_key, 0, -1, withscores=True)
    trades = redis_client.lrange(trades_key, -50, -1)
    
    bids_list = []
    for data, score in bids:
        order = json.loads(data)
        bids_list.append({
            'price': order['price'],
            'quantity': order['quantity'],
            'order_id': order['order_id']
        })
    
    asks_list = []
    for data, score in asks:
        order = json.loads(data)
        asks_list.append({
            'price': order['price'],
            'quantity': order['quantity'],
            'order_id': order['order_id']
        })
    
    trades_list = []
    for t in trades:
        trades_list.append(json.loads(t))
    
    best_bid = bids_list[0]['price'] if bids_list else 0
    best_ask = asks_list[0]['price'] if asks_list else 0
    
    return {
        'bids': bids_list,
        'asks': asks_list,
        'trades': trades_list,
        'best_bid': best_bid,
        'best_ask': best_ask,
    }


def add_order(order_id: str, symbol: str, price: float, quantity: int, side: str, account_id: str = "") -> Tuple[List[dict], bool]:
    bids_key = f'orderbook:{symbol}:bids'
    asks_key = f'orderbook:{symbol}:asks'
    trades_key = f'orderbook:{symbol}:trades'
    
    trades = []
    fully_filled = False
    
    if side == 'BUY':
        while quantity > 0:
            min_ask = redis_client.zrange(asks_key, 0, 0, withscores=True)
            if not min_ask:
                break
            
            ask_data, ask_score = min_ask[0]
            ask = json.loads(ask_data)
            
            if ask['price'] > price:
                break
            
            trade_qty = min(quantity, ask['quantity'])
            
            trade = {
                'price': ask['price'],
                'quantity': trade_qty,
                'buy_order_id': order_id,
                'sell_order_id': ask['order_id'],
                'buy_account_id': account_id,
                'sell_account_id': ask.get('account_id', ''),
            }
            
            redis_client.lpush(trades_key, json.dumps(trade))
            trades.append(trade)
            
            ask['quantity'] -= trade_qty
            quantity -= trade_qty
            
            if ask['quantity'] == 0:
                redis_client.zrem(asks_key, ask_data)
            else:
                redis_client.zrem(asks_key, ask_data)
                redis_client.zadd(asks_key, {json.dumps(ask): ask['price']})
        
        if quantity > 0:
            new_order = {
                'order_id': order_id,
                'price': price,
                'quantity': quantity,
                'side': side,
                'account_id': account_id,
            }
            redis_client.zadd(bids_key, {json.dumps(new_order): -price})
        else:
            fully_filled = True
    
    elif side == 'SELL':
        while quantity > 0:
            max_bid = redis_client.zrange(bids_key, 0, 0, withscores=True)
            if not max_bid:
                break
            
            bid_data, bid_score = max_bid[0]
            bid = json.loads(bid_data)
            
            if bid['price'] < price:
                break
            
            trade_qty = min(quantity, bid['quantity'])
            
            trade = {
                'price': bid['price'],
                'quantity': trade_qty,
                'buy_order_id': bid['order_id'],
                'sell_order_id': order_id,
                'buy_account_id': bid.get('account_id', ''),
                'sell_account_id': account_id,
            }
            
            redis_client.lpush(trades_key, json.dumps(trade))
            trades.append(trade)
            
            bid['quantity'] -= trade_qty
            quantity -= trade_qty
            
            if bid['quantity'] == 0:
                redis_client.zrem(bids_key, bid_data)
            else:
                redis_client.zrem(bids_key, bid_data)
                redis_client.zadd(bids_key, {json.dumps(bid): -bid['price']})
        
        if quantity > 0:
            new_order = {
                'order_id': order_id,
                'price': price,
                'quantity': quantity,
                'side': side,
                'account_id': account_id,
            }
            redis_client.zadd(asks_key, {json.dumps(new_order): price})
        else:
            fully_filled = True
    
    return trades, fully_filled


def cancel_order(order_id: str, symbol: str, side: str) -> Tuple[bool, int]:
    """Cancel order in order book. Returns (found, removed_quantity)."""
    bids_key = f'orderbook:{symbol}:bids'
    asks_key = f'orderbook:{symbol}:asks'

    key = bids_key if side == 'BUY' else asks_key
    orders = redis_client.zrange(key, 0, -1)

    for data in orders:
        order = json.loads(data)
        if order['order_id'] == order_id:
            redis_client.zrem(key, data)
            return True, order.get('quantity', 0)
    return False, 0


def get_trade_history(symbol: str = '600519', limit: int = 50):
    trades_key = f'orderbook:{symbol}:trades'
    trades = redis_client.lrange(trades_key, -limit, -1)
    return [json.loads(t) for t in trades]


def get_queue_length(symbol: str = '600519'):
    bids_key = f'orderbook:{symbol}:bids'
    asks_key = f'orderbook:{symbol}:asks'
    
    bid_count = redis_client.zcard(bids_key)
    ask_count = redis_client.zcard(asks_key)
    
    return {
        'bid_count': bid_count,
        'ask_count': ask_count,
        'total_count': bid_count + ask_count,
    }


def clear_order_book(symbol: str = '600519'):
    bids_key = f'orderbook:{symbol}:bids'
    asks_key = f'orderbook:{symbol}:asks'
    trades_key = f'orderbook:{symbol}:trades'

    redis_client.delete(bids_key, asks_key, trades_key)


# ===== 竞价模式管理 =====

AUCTION_MODE_KEY = 'auction_mode'


def get_auction_mode() -> str:
    mode = redis_client.get(AUCTION_MODE_KEY)
    return mode if mode else 'continuous'


def set_auction_mode(mode: str):
    redis_client.set(AUCTION_MODE_KEY, mode)


# ===== Market data ticker =====

def get_market_data(symbol_list: List[str] = None):
    """Return simulated market data (reference price + best bid/ask from order book)."""
    from .risk_engine import get_reference_price, get_symbol_name
    if symbol_list is None:
        symbol_list = ['600519', '000001', '000858', '002594', '300750', '601318', '601888', '603288']

    result = []
    for symbol in symbol_list:
        book = get_order_book(symbol)
        ref_price = get_reference_price(symbol)
        best_bid = book['best_bid'] or ref_price
        best_ask = book['best_ask'] or ref_price
        last_price = book['trades'][-1]['price'] if book['trades'] else ref_price

        result.append({
            'symbol': symbol,
            'name': get_symbol_name(symbol),
            'reference_price': ref_price,
            'last_price': last_price,
            'best_bid': best_bid,
            'best_ask': best_ask,
            'change': last_price - ref_price,
            'change_pct': ((last_price - ref_price) / ref_price * 100) if ref_price else 0,
        })
    return result


# ===== 只入簿不撮合（集合竞价模式用） =====

def add_order_to_book_only(order_id: str, symbol: str, price: float, quantity: int, side: str, account_id: str = ""):
    """集合竞价模式下，订单只进入订单簿，不触发撮合"""
    bids_key = f'orderbook:{symbol}:bids'
    asks_key = f'orderbook:{symbol}:asks'

    new_order = {
        'order_id': order_id,
        'price': price,
        'quantity': quantity,
        'side': side,
        'account_id': account_id,
    }

    if side == 'BUY':
        redis_client.zadd(bids_key, {json.dumps(new_order): -price})
    elif side == 'SELL':
        redis_client.zadd(asks_key, {json.dumps(new_order): price})


# ===== 集合竞价撮合 =====

def call_auction_match(symbol: str) -> Tuple[List[dict], float]:
    """
    集合竞价：根据订单簿中所有订单计算最大成交量价格，一次性集中撮合。
    成交价确定原则：
      1. 可实现最大成交量
      2. 高于该价格的买入申报与低于该价格的卖出申报全部成交
      3. 与该价格相同的买方或卖方至少有一方全部成交
    所有交易以同一价格（成交价）成交。
    """
    bids_key = f'orderbook:{symbol}:bids'
    asks_key = f'orderbook:{symbol}:asks'
    trades_key = f'orderbook:{symbol}:trades'

    bid_data = redis_client.zrange(bids_key, 0, -1, withscores=True)
    ask_data = redis_client.zrange(asks_key, 0, -1, withscores=True)

    if not bid_data or not ask_data:
        return [], 0.0

    bids = [json.loads(data) for data, _ in bid_data]
    asks = [json.loads(data) for data, _ in ask_data]

    # 生成候选价格（所有买价和卖价的并集）
    candidate_prices = set()
    for b in bids:
        candidate_prices.add(b['price'])
    for a in asks:
        candidate_prices.add(a['price'])

    # 计算最大成交量价格
    best_price = 0.0
    max_volume = 0

    for price in sorted(candidate_prices):
        buy_volume = sum(b['quantity'] for b in bids if b['price'] >= price)
        sell_volume = sum(a['quantity'] for a in asks if a['price'] <= price)
        volume = min(buy_volume, sell_volume)

        if volume > max_volume:
            max_volume = volume
            best_price = price

    if max_volume == 0:
        return [], 0.0

    # 筛选可成交订单，按价格优先排序
    # 买盘：较高价格优先（降序）
    eligible_bids = sorted([b for b in bids if b['price'] >= best_price],
                           key=lambda x: -x['price'])
    # 卖盘：较低价格优先（升序）
    eligible_asks = sorted([a for a in asks if a['price'] <= best_price],
                           key=lambda x: x['price'])

    # 逐笔撮合，所有成交以 best_price 成交
    trades = []
    remaining_bids = [dict(b) for b in eligible_bids]
    remaining_asks = [dict(a) for a in eligible_asks]

    bid_idx = 0
    ask_idx = 0

    while bid_idx < len(remaining_bids) and ask_idx < len(remaining_asks):
        bid = remaining_bids[bid_idx]
        ask = remaining_asks[ask_idx]

        trade_qty = min(bid['quantity'], ask['quantity'])

        trade = {
            'price': best_price,
            'quantity': trade_qty,
            'buy_order_id': bid['order_id'],
            'sell_order_id': ask['order_id'],
            'buy_account_id': bid.get('account_id', ''),
            'sell_account_id': ask.get('account_id', ''),
        }

        redis_client.lpush(trades_key, json.dumps(trade))
        trades.append(trade)

        bid['quantity'] -= trade_qty
        ask['quantity'] -= trade_qty

        if bid['quantity'] == 0:
            bid_idx += 1
        if ask['quantity'] == 0:
            ask_idx += 1

    # 清空订单簿，重新加入未成交和部分成交的订单
    redis_client.delete(bids_key, asks_key)

    # 买价 < best_price 的买单（未参与撮合，原样加回）
    for b in bids:
        if b['price'] < best_price:
            redis_client.zadd(bids_key, {json.dumps(b): -b['price']})

    # 部分成交的买单（剩余数量 > 0）
    for rb in remaining_bids:
        if rb['quantity'] > 0:
            redis_client.zadd(bids_key, {json.dumps(rb): -rb['price']})

    # 卖价 > best_price 的卖单（未参与撮合，原样加回）
    for a in asks:
        if a['price'] > best_price:
            redis_client.zadd(asks_key, {json.dumps(a): a['price']})

    # 部分成交的卖单（剩余数量 > 0）
    for ra in remaining_asks:
        if ra['quantity'] > 0:
            redis_client.zadd(asks_key, {json.dumps(ra): ra['price']})

    return trades, best_price
