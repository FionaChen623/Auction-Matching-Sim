from pydantic import BaseModel
from datetime import datetime
from typing import List


class OrderCreate(BaseModel):
    account_id: str
    symbol: str
    side: str
    price: float
    quantity: int


class OrderResponse(BaseModel):
    order_id: str
    account_id: str
    symbol: str
    side: str
    price: float
    quantity: int
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


class OrderEventResponse(BaseModel):
    event_id: int
    order_id: str
    step: int
    node: str
    event_type: str
    status: str
    message: str
    created_at: datetime

    class Config:
        from_attributes = True


class AccountResponse(BaseModel):
    account_id: str
    cash_available: float
    position_quantity: int

    class Config:
        from_attributes = True


class ResetResponse(BaseModel):
    message: str
