import uuid
from sqlalchemy.orm import Session
from .models import Order
from .schemas import OrderCreate, OrderResponse
from .risk_engine import (
    check_risk,
    freeze_account_for_order,
    confirm_fill,
    unfreeze_account_for_order,
)
from .event_service import create_event
from .queue_service import enqueue_order
from .order_book import (
    add_order as add_to_order_book,
    add_order_to_book_only,
    cancel_order as remove_from_order_book,
    get_auction_mode,
    call_auction_match,
)
from .seed import DEFAULT_SYMBOL


async def create_order(db: Session, order_data: OrderCreate) -> OrderResponse:
    order_id = f"ORD{uuid.uuid4().hex[:8].upper()}"

    order = Order(
        order_id=order_id,
        account_id=order_data.account_id,
        symbol=order_data.symbol or DEFAULT_SYMBOL,
        side=order_data.side,
        price=order_data.price,
        quantity=order_data.quantity,
        status="CLIENT_SUBMITTED"
    )
    db.add(order)
    db.commit()
    db.refresh(order)

    await create_event(
        db=db,
        order_id=order_id,
        step=1,
        node="Client",
        event_type="ORDER_SUBMITTED",
        status="CLIENT_SUBMITTED",
        message="Order submitted by client"
    )

    await create_event(
        db=db,
        order_id=order_id,
        step=2,
        node="API Gateway",
        event_type="REQUEST_RECEIVED",
        status="GATEWAY_RECEIVED",
        message="API Gateway received order request"
    )

    await create_event(
        db=db,
        order_id=order_id,
        step=3,
        node="OMS",
        event_type="ORDER_CREATED",
        status="OMS_CREATED",
        message="Order created in OMS"
    )

    await create_event(
        db=db,
        order_id=order_id,
        step=4,
        node="Risk Engine",
        event_type="RISK_CHECKING",
        status="RISK_CHECKING",
        message="Risk check in progress"
    )

    risk_result = check_risk(db, order.account_id, order.symbol, order.side, order.price, order.quantity)

    if risk_result.passed:
        order.status = "RISK_PASSED"

        # Freeze cash/position immediately after risk check passes
        freeze_account_for_order(db, order.account_id, order.symbol, order.side, order.price, order.quantity)

        await create_event(
            db=db,
            order_id=order_id,
            step=5,
            node="Risk Engine",
            event_type="RISK_PASSED",
            status="RISK_PASSED",
            message=f"{risk_result.message}; Frozen {'cash' if order.side == 'BUY' else 'position'} for order"
        )

        await create_event(
            db=db,
            order_id=order_id,
            step=6,
            node="Redis Queue",
            event_type="ORDER_QUEUED",
            status="QUEUED_IN_REDIS",
            message="Order queued for counter processing"
        )

        enqueue_order(order_id)
    else:
        order.status = "RISK_REJECTED"
        await create_event(
            db=db,
            order_id=order_id,
            step=5,
            node="Risk Engine",
            event_type="RISK_REJECTED",
            status="RISK_REJECTED",
            message=risk_result.message
        )

        await create_event(
            db=db,
            order_id=order_id,
            step=6,
            node="Execution Report",
            event_type="REPORT_RETURNED",
            status="EXECUTION_REPORT_RETURNED",
            message=f"Order rejected by risk engine: {risk_result.message}"
        )

    db.commit()
    db.refresh(order)

    return OrderResponse.from_orm(order)


async def process_order_in_counter(db: Session, order_id: str):
    order = db.query(Order).filter(Order.order_id == order_id).first()
    if not order:
        return

    await create_event(
        db=db,
        order_id=order_id,
        step=7,
        node="Counter Processor",
        event_type="COUNTER_PROCESSING",
        status="COUNTER_PROCESSING",
        message="Counter processing order"
    )

    await create_event(
        db=db,
        order_id=order_id,
        step=8,
        node="Exchange Simulator",
        event_type="EXCHANGE_MATCHING",
        status="EXCHANGE_MATCHING",
        message="Sending order to exchange order book for matching"
    )

    # 集合竞价模式：只入簿不撮合，等待集中撮合
    if get_auction_mode() == 'call':
        add_order_to_book_only(order.order_id, order.symbol, order.price, order.quantity, order.side, order.account_id)
        order.status = "QUEUED_IN_BOOK"
        await create_event(
            db=db,
            order_id=order_id,
            step=9,
            node="Exchange Simulator",
            event_type="ORDER_QUEUED",
            status="QUEUED_IN_BOOK",
            message=f"Order placed in order book (集合竞价模式), waiting for auction match"
        )
        await create_event(
            db=db,
            order_id=order_id,
            step=10,
            node="Execution Report",
            event_type="REPORT_RETURNED",
            status="EXECUTION_REPORT_RETURNED",
            message=f"Execution report returned: {order.status} (集合竞价)"
        )
        db.commit()
        db.refresh(order)
        return

    # 连续竞价模式：逐笔撮合
    trades, fully_filled = add_to_order_book(order.order_id, order.symbol, order.price, order.quantity, order.side, order.account_id)

    if trades:
        total_traded = sum(t['quantity'] for t in trades)
        
        for i, trade in enumerate(trades):
            await create_event(
                db=db,
                order_id=order_id,
                step=9 + i,
                node="Exchange Simulator",
                event_type="TRADE_EXECUTED",
                status="TRADED",
                message=f"Trade executed: {trade['quantity']} shares at {trade['price']}"
            )
        
        for trade in trades:
            # Use order.price as frozen price and trade['price'] as actual fill price
            confirm_fill(db, order.account_id, order.symbol, order.side, order.price, trade['price'], trade['quantity'])

            if order.side == 'BUY':
                counterparty_id = trade['sell_account_id']
                counterparty_side = 'SELL'
            else:
                counterparty_id = trade['buy_account_id']
                counterparty_side = 'BUY'
            confirm_fill(db, counterparty_id, order.symbol, counterparty_side, trade['price'], trade['price'], trade['quantity'])
        
        if fully_filled:
            order.status = "FILLED"
            await create_event(
                db=db,
                order_id=order_id,
                step=10 + len(trades),
                node="Exchange Simulator",
                event_type="ORDER_FILLED",
                status="FILLED",
                message=f"Order fully filled: {total_traded} shares"
            )
        else:
            order.status = "PARTIALLY_FILLED"
            remaining_qty = order.quantity - total_traded
            await create_event(
                db=db,
                order_id=order_id,
                step=10 + len(trades),
                node="Exchange Simulator",
                event_type="ORDER_PARTIAL_FILLED",
                status="PARTIALLY_FILLED",
                message=f"Order partially filled: {total_traded}/{order.quantity} shares, remaining {remaining_qty} in order book"
            )
    else:
        order.status = "QUEUED_IN_BOOK"
        await create_event(
            db=db,
            order_id=order_id,
            step=9,
            node="Exchange Simulator",
            event_type="ORDER_QUEUED",
            status="QUEUED_IN_BOOK",
            message=f"Order placed in order book at price {order.price}, waiting for matching"
        )

    await create_event(
        db=db,
        order_id=order_id,
        step=11 + len(trades),
        node="Execution Report",
        event_type="REPORT_RETURNED",
        status="EXECUTION_REPORT_RETURNED",
        message=f"Execution report returned: {order.status}"
    )

    db.commit()
    db.refresh(order)


def get_order(db: Session, order_id: str):
    return db.query(Order).filter(Order.order_id == order_id).first()


async def process_call_auction(db: Session, symbol: str):
    """执行集合竞价撮合：计算最大成交量价格，一次性集中撮合所有可成交订单"""
    trades, auction_price = call_auction_match(symbol)

    if not trades:
        return {
            "auction_price": 0,
            "trade_count": 0,
            "total_volume": 0,
            "message": "No trades matched (无足够可成交订单)",
        }

    total_volume = sum(t['quantity'] for t in trades)

    # 更新买卖双方账户（集合竞价成交价可能不同于订单委托价）
    for trade in trades:
        buy_order = db.query(Order).filter(Order.order_id == trade['buy_order_id']).first()
        sell_order = db.query(Order).filter(Order.order_id == trade['sell_order_id']).first()
        if buy_order:
            confirm_fill(db, trade['buy_account_id'], symbol, 'BUY', buy_order.price, trade['price'], trade['quantity'])
        if sell_order:
            confirm_fill(db, trade['sell_account_id'], symbol, 'SELL', sell_order.price, trade['price'], trade['quantity'])

    # 按 order_id 汇总每个订单的成交量
    order_filled_qty = {}
    for trade in trades:
        for oid in [trade['buy_order_id'], trade['sell_order_id']]:
            order_filled_qty[oid] = order_filled_qty.get(oid, 0) + trade['quantity']

    # 更新订单状态并创建事件
    for order_id, filled_qty in order_filled_qty.items():
        order = db.query(Order).filter(Order.order_id == order_id).first()
        if not order:
            continue

        if filled_qty >= order.quantity:
            order.status = "FILLED"
            status_msg = f"集合竞价全部成交: {filled_qty}/{order.quantity} shares at {auction_price}"
        else:
            order.status = "PARTIALLY_FILLED"
            status_msg = f"集合竞价部分成交: {filled_qty}/{order.quantity} shares at {auction_price}"

        await create_event(
            db=db,
            order_id=order_id,
            step=20,
            node="Exchange Simulator",
            event_type="TRADE_EXECUTED",
            status="TRADED",
            message=f"集合竞价成交: {filled_qty} shares at {auction_price}"
        )
        await create_event(
            db=db,
            order_id=order_id,
            step=21,
            node="Exchange Simulator",
            event_type="ORDER_FILLED" if filled_qty >= order.quantity else "ORDER_PARTIAL_FILLED",
            status="FILLED" if filled_qty >= order.quantity else "PARTIALLY_FILLED",
            message=status_msg
        )
        await create_event(
            db=db,
            order_id=order_id,
            step=22,
            node="Execution Report",
            event_type="REPORT_RETURNED",
            status="EXECUTION_REPORT_RETURNED",
            message=f"集合竞价 execution report: {order.status}"
        )

    db.commit()

    return {
        "auction_price": auction_price,
        "trade_count": len(trades),
        "total_volume": total_volume,
        "message": f"Call auction completed: price {auction_price}, {len(trades)} trades, total {total_volume} shares",
    }


async def cancel_order(db: Session, order_id: str):
    """Cancel an order that is not yet fully filled. Unfreeze cash/position and remove from order book."""
    from .order_book import cancel_order as remove_from_order_book

    order = db.query(Order).filter(Order.order_id == order_id).first()
    if not order:
        return None

    if order.status in ("FILLED", "RISK_REJECTED", "EXECUTION_REPORT_RETURNED", "CANCELLED"):
        return False

    # Remove from order book if it is still there
    removed = remove_from_order_book(order_id, order.symbol, order.side)

    # Calculate remaining unfilled quantity
    events = db.query(create_event.__wrapped__) if False else []
    # Use order quantity minus already filled quantity
    filled_qty = 0
    for event in db.query(create_event.__wrapped__) if False else []:
        pass

    # Simplified: unfreeze based on order quantity minus current status
    if order.status == "PARTIALLY_FILLED":
        # Need to know filled quantity; infer from trades in order book
        from .order_book import get_trade_history
        trades = get_trade_history(order.symbol, 1000)
        filled_qty = sum(
            t['quantity'] for t in trades
            if t.get('buy_order_id') == order_id or t.get('sell_order_id') == order_id
        )
    else:
        filled_qty = 0

    remaining_qty = order.quantity - filled_qty

    if remaining_qty > 0:
        unfreeze_account_for_order(db, order.account_id, order.symbol, order.side, order.price, remaining_qty)

    order.status = "CANCELLED"

    await create_event(
        db=db,
        order_id=order_id,
        step=30,
        node="OMS",
        event_type="ORDER_CANCELLED",
        status="CANCELLED",
        message=f"Order cancelled, unfroze remaining {remaining_qty} shares/cash"
    )

    await create_event(
        db=db,
        order_id=order_id,
        step=31,
        node="Execution Report",
        event_type="REPORT_RETURNED",
        status="EXECUTION_REPORT_RETURNED",
        message="Execution report returned: CANCELLED"
    )

    db.commit()
    db.refresh(order)
    return True
