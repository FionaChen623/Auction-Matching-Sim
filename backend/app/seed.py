from .database import engine, SessionLocal
from .models import Base, Account, Position

SYMBOL_LIST = ["600519", "000001", "000858"]
DEFAULT_SYMBOL = "600519"

ACCOUNT_SEEDS = [
    {
        "account_id": "A001",
        "cash": 1000000,
        "positions": {"600519": 500, "000001": 300, "000858": 200},
    },
    {
        "account_id": "A002",
        "cash": 500000,
        "positions": {"600519": 200, "000001": 100},
    },
    {
        "account_id": "A003",
        "cash": 2000000,
        "positions": {"600519": 1000, "000858": 500},
    },
    {
        "account_id": "A004",
        "cash": 800000,
        "positions": {"000001": 500, "000858": 300},
    },
    {
        "account_id": "A005",
        "cash": 1500000,
        "positions": {"600519": 800, "000001": 400, "000858": 600},
    },
    {
        "account_id": "A006",
        "cash": 300000,
        "positions": {"600519": 100},
    },
]


def init_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        for seed in ACCOUNT_SEEDS:
            account = Account(
                account_id=seed["account_id"],
                cash_available=seed["cash"],
            )
            db.add(account)
            for symbol, qty in seed["positions"].items():
                position = Position(
                    account_id=seed["account_id"],
                    symbol=symbol,
                    quantity=qty,
                )
                db.add(position)
        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    init_db()
    print("Database initialized with seed data")
