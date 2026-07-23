from sqlalchemy.orm import Session
from .models import OrderEvent
from .schemas import OrderEventResponse
from .websocket_manager import manager


async def create_event(
    db: Session,
    order_id: str,
    step: int,
    node: str,
    event_type: str,
    status: str,
    message: str
) -> OrderEvent:
    event = OrderEvent(
        order_id=order_id,
        step=step,
        node=node,
        event_type=event_type,
        status=status,
        message=message
    )
    db.add(event)
    db.commit()
    db.refresh(event)

    await manager.broadcast({
        "type": "order_event",
        "data": OrderEventResponse.from_orm(event).dict()
    })

    return event


def get_order_events(db: Session, order_id: str):
    return db.query(OrderEvent).filter(OrderEvent.order_id == order_id).order_by(OrderEvent.step).all()
