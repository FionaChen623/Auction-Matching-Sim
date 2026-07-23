import asyncio
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.database import SessionLocal, engine
from app.models import Base
from app.queue_service import dequeue_order
from app.order_service import process_order_in_counter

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


async def worker():
    print("Worker started. Waiting for orders...")
    while True:
        order_id = dequeue_order()
        if order_id:
            print(f"Processing order: {order_id}")
            db = SessionLocal()
            try:
                await process_order_in_counter(db, order_id)
                print(f"Order {order_id} processed successfully")
            except Exception as e:
                print(f"Error processing order {order_id}: {e}")
            finally:
                db.close()


if __name__ == "__main__":
    asyncio.run(worker())
