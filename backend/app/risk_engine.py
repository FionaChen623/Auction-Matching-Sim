from sqlalchemy.orm import Session
from .models import Account, Position


class RiskResult:
    def __init__(self, passed: bool, message: str):
        self.passed = passed
        self.message = message


SYMBOL_LIMITS = {
    '600519': (1620.0, 1980.0),
    '000001': (10.0, 20.0),
    '000858': (100.0, 200.0),
    '002594': (150.0, 350.0),
    '300750': (300.0, 600.0),
    '601318': (40.0, 80.0),
    '601888': (50.0, 100.0),
    '603288': (30.0, 60.0),
}

DEFAULT_LIMIT_DOWN = 0.01
DEFAULT_LIMIT_UP = 99999.0


# Simulated reference prices for market data ticker
SYMBOL_REF_PRICES = {
    '600519': 1800.0,
    '000001': 15.0,
    '000858': 150.0,
    '002594': 250.0,
    '300750': 450.0,
    '601318': 60.0,
    '601888': 75.0,
    '603288': 45.0,
}


SYMBOL_NAMES = {
    '600519': 'Kweichow Moutai',
    '000001': 'Ping An Bank',
    '000858': 'Wuliangye',
    '002594': 'BYD',
    '300750': 'CATL',
    '601318': 'Ping An Insurance',
    '601888': 'China Tourism Group',
    '603288': 'Foshan Haitian',
}


def get_symbol_limits(symbol: str):
    return SYMBOL_LIMITS.get(symbol, (DEFAULT_LIMIT_DOWN, DEFAULT_LIMIT_UP))


def get_symbol_name(symbol: str) -> str:
    return SYMBOL_NAMES.get(symbol, symbol)


def get_reference_price(symbol: str) -> float:
    return SYMBOL_REF_PRICES.get(symbol, 100.0)


def get_position_for_update(db: Session, account_id: str, symbol: str) -> Position:
    pos = db.query(Position).filter(
        Position.account_id == account_id,
        Position.symbol == symbol
    ).with_for_update().first()
    if not pos:
        pos = Position(
            account_id=account_id,
            symbol=symbol,
            quantity=0,
            quantity_frozen=0,
        )
        db.add(pos)
        db.flush()
    return pos


def get_position_quantity(db: Session, account_id: str, symbol: str) -> int:
    pos = db.query(Position).filter(
        Position.account_id == account_id,
        Position.symbol == symbol
    ).first()
    return pos.quantity if pos else 0


def check_risk(db: Session, account_id: str, symbol: str, side: str, price: float, quantity: int) -> RiskResult:
    if quantity % 100 != 0:
        return RiskResult(False, f"Quantity {quantity} must be a multiple of 100")

    limit_down, limit_up = get_symbol_limits(symbol)
    if price < limit_down or price > limit_up:
        return RiskResult(False, f"Price {price} is outside limit range [{limit_down}, {limit_up}]")

    account = db.query(Account).filter(Account.account_id == account_id).with_for_update().first()
    if not account:
        return RiskResult(False, f"Account {account_id} not found")

    if side == "BUY":
        total_cost = price * quantity
        if total_cost > account.cash_available:
            return RiskResult(False, f"Insufficient cash: {account.cash_available:,.2f} < {total_cost:,.2f}")
        return RiskResult(True, "Risk check passed")

    elif side == "SELL":
        position = get_position_for_update(db, account_id, symbol)
        if quantity > position.quantity:
            return RiskResult(False, f"Insufficient position of {symbol}: {position.quantity} < {quantity}")
        return RiskResult(True, "Risk check passed")

    return RiskResult(False, f"Invalid side: {side}")


def freeze_account_for_order(db: Session, account_id: str, symbol: str, side: str, price: float, quantity: int):
    """After risk check passed, freeze cash or position immediately."""
    account = db.query(Account).filter(Account.account_id == account_id).with_for_update().first()
    if not account:
        return

    if side == "BUY":
        total_cost = price * quantity
        account.cash_available -= total_cost
        account.cash_frozen += total_cost
    elif side == "SELL":
        position = get_position_for_update(db, account_id, symbol)
        position.quantity -= quantity
        position.quantity_frozen += quantity

    db.flush()


def unfreeze_account_for_order(db: Session, account_id: str, symbol: str, side: str, price: float, quantity: int):
    """Cancel order: unfreeze the remaining cash or position."""
    account = db.query(Account).filter(Account.account_id == account_id).with_for_update().first()
    if not account:
        return

    if side == "BUY":
        total_cost = price * quantity
        account.cash_frozen -= total_cost
        account.cash_available += total_cost
    elif side == "SELL":
        position = get_position_for_update(db, account_id, symbol)
        position.quantity_frozen -= quantity
        position.quantity += quantity

    db.flush()


def confirm_fill(db: Session, account_id: str, symbol: str, side: str, frozen_price: float, fill_price: float, quantity: int):
    """After trade execution: convert frozen amount to actual fill, refund/pay the price difference."""
    account = db.query(Account).filter(Account.account_id == account_id).with_for_update().first()
    if not account:
        return

    if side == "BUY":
        frozen_amount = frozen_price * quantity
        actual_cost = fill_price * quantity
        # Unfreeze the originally reserved cash
        account.cash_frozen -= frozen_amount
        # Pay actual cost from available cash, refund difference
        account.cash_available += (frozen_amount - actual_cost)

        position = get_position_for_update(db, account_id, symbol)
        position.quantity += quantity
    elif side == "SELL":
        # Unfreeze the sold position
        position = get_position_for_update(db, account_id, symbol)
        position.quantity_frozen -= quantity

        # Add cash proceeds
        proceeds = fill_price * quantity
        account.cash_available += proceeds

    db.flush()


def update_account_after_fill(db: Session, account_id: str, symbol: str, side: str, price: float, quantity: int):
    """Backward-compatible wrapper used by legacy call sites (assumes order price equals fill price)."""
    confirm_fill(db, account_id, symbol, side, price, price, quantity)
