import redis

REDIS_URL = "redis://localhost:6379/0"
COUNTER_QUEUE = "counter_queue"

redis_client = redis.Redis.from_url(REDIS_URL)


def enqueue_order(order_id: str):
    redis_client.rpush(COUNTER_QUEUE, order_id)


def dequeue_order() -> str:
    result = redis_client.blpop(COUNTER_QUEUE, timeout=0)
    if result:
        return result[1].decode("utf-8")
    return None
