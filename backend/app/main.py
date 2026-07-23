from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from .database import engine, get_db
from .models import Base, Account, Position
from .schemas import OrderCreate, OrderResponse, OrderEventResponse, ResetResponse
from .order_service import create_order, get_order, process_call_auction, cancel_order
from .event_service import get_order_events
from .order_book import get_order_book, get_trade_history, get_queue_length, clear_order_book, get_auction_mode, set_auction_mode, get_market_data
from .seed import init_db, SYMBOL_LIST
from .websocket_manager import manager

Base.metadata.create_all(bind=engine)

# SQLite schema migration: add frozen columns if missing
from sqlalchemy import inspect, text

def migrate_db():
    inspector = inspect(engine)
    with engine.connect() as conn:
        account_cols = {c['name'] for c in inspector.get_columns('accounts')}
        if 'cash_frozen' not in account_cols:
            conn.execute(text("ALTER TABLE accounts ADD COLUMN cash_frozen REAL DEFAULT 0"))
            conn.commit()

        position_cols = {c['name'] for c in inspector.get_columns('positions')}
        if 'quantity_frozen' not in position_cols:
            conn.execute(text("ALTER TABLE positions ADD COLUMN quantity_frozen INTEGER DEFAULT 0"))
            conn.commit()

migrate_db()

app = FastAPI(title="Brokerage Order Flow Visualizer")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    init_db()


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)


@app.post("/api/orders", response_model=OrderResponse)
async def submit_order(order_data: OrderCreate, db: Session = Depends(get_db)):
    return await create_order(db, order_data)


@app.get("/api/orders/{order_id}", response_model=OrderResponse)
def get_order_by_id(order_id: str, db: Session = Depends(get_db)):
    order = get_order(db, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


@app.get("/api/orders/{order_id}/events", response_model=list[OrderEventResponse])
def get_events_by_order_id(order_id: str, db: Session = Depends(get_db)):
    events = get_order_events(db, order_id)
    return events


@app.post("/api/reset", response_model=ResetResponse)
def reset_demo():
    init_db()
    clear_order_book()
    return {"message": "Demo data reset successfully"}


@app.get("/api/order-book")
def get_order_book_endpoint(symbol: str = "600519"):
    return get_order_book(symbol)


@app.get("/api/trades")
def get_trades_endpoint(symbol: str = "600519", limit: int = 50):
    return get_trade_history(symbol, limit)


@app.get("/api/queue")
def get_queue_endpoint(symbol: str = "600519"):
    return get_queue_length(symbol)


@app.get("/api/auction-mode")
def get_auction_mode_endpoint():
    return {"mode": get_auction_mode()}


@app.post("/api/auction-mode")
def set_auction_mode_endpoint(mode: str):
    if mode not in ("continuous", "call"):
        raise HTTPException(status_code=400, detail="Invalid mode, must be 'continuous' or 'call'")
    set_auction_mode(mode)
    return {"mode": mode}


@app.post("/api/call-auction")
async def call_auction_endpoint(symbol: str = "600519", db: Session = Depends(get_db)):
    result = await process_call_auction(db, symbol)
    return result


@app.post("/api/orders/{order_id}/cancel")
async def cancel_order_endpoint(order_id: str, db: Session = Depends(get_db)):
    result = await cancel_order(db, order_id)
    if result is None:
        raise HTTPException(status_code=404, detail="Order not found")
    if result is False:
        raise HTTPException(status_code=400, detail="Order cannot be cancelled")
    return {"message": "Order cancelled successfully", "order_id": order_id}


@app.get("/api/market-data")
def market_data_endpoint():
    return get_market_data()


@app.get("/api/admin/accounts")
def list_accounts(db: Session = Depends(get_db)):
    accounts = db.query(Account).all()
    result = []
    for acc in accounts:
        positions = db.query(Position).filter(Position.account_id == acc.account_id).all()
        pos_list = [{"symbol": p.symbol, "quantity": p.quantity, "quantity_frozen": p.quantity_frozen} for p in positions if p.quantity > 0 or p.quantity_frozen > 0]
        position_value = sum(p.quantity * get_avg_price(p.symbol) for p in positions)
        frozen_position_value = sum(p.quantity_frozen * get_avg_price(p.symbol) for p in positions)
        total_assets = acc.cash_available + acc.cash_frozen + position_value + frozen_position_value
        result.append({
            "account_id": acc.account_id,
            "cash_available": acc.cash_available,
            "cash_frozen": acc.cash_frozen,
            "positions": pos_list,
            "position_count": len(pos_list),
            "total_position_value": position_value,
            "frozen_position_value": frozen_position_value,
            "total_assets": total_assets,
        })
    return result


@app.get("/api/admin/accounts/{account_id}")
def get_account_detail(account_id: str, db: Session = Depends(get_db)):
    account = db.query(Account).filter(Account.account_id == account_id).first()
    if not account:
        raise HTTPException(status_code=404, detail="Account not found")
    positions = db.query(Position).filter(Position.account_id == account_id).all()
    pos_list = [{"symbol": p.symbol, "quantity": p.quantity, "quantity_frozen": p.quantity_frozen} for p in positions if p.quantity > 0 or p.quantity_frozen > 0]
    return {
        "account_id": account.account_id,
        "cash_available": account.cash_available,
        "cash_frozen": account.cash_frozen,
        "positions": pos_list,
    }


@app.get("/api/admin/symbols")
def list_symbols(db: Session = Depends(get_db)):
    positions = db.query(Position).all()
    symbol_map = {}
    for p in positions:
        if p.symbol not in symbol_map:
            symbol_map[p.symbol] = {"symbol": p.symbol, "total_shares": 0, "holder_count": 0}
        if p.quantity > 0:
            symbol_map[p.symbol]["total_shares"] += p.quantity
            symbol_map[p.symbol]["holder_count"] += 1
    for sym in SYMBOL_LIST:
        if sym not in symbol_map:
            symbol_map[sym] = {"symbol": sym, "total_shares": 0, "holder_count": 0}
    return list(symbol_map.values())


def get_avg_price(symbol: str) -> float:
    prices = {
        "600519": 1800.0,
        "000001": 15.0,
        "000858": 150.0,
    }
    return prices.get(symbol, 100.0)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
