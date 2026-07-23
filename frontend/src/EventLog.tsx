import React, { useEffect, useRef } from 'react';
import { OrderEvent } from './types';

interface EventLogProps {
  events: OrderEvent[];
}

function getEventClass(status: string): string {
  if (status.includes('PROCESSING') || status.includes('CHECKING') || status.includes('RECEIVED')) {
    return 'processing';
  }
  if (status.includes('PASSED') || status.includes('FILLED') || status.includes('CREATED')) {
    return 'passed';
  }
  if (status.includes('REJECTED')) {
    return 'rejected';
  }
  if (status.includes('RETURNED')) {
    return 'finished';
  }
  return '';
}

function formatTime(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    millisecond: '3-digit',
  });
}

export default function EventLog({ events }: EventLogProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [events]);

  if (events.length === 0) {
    return (
      <div className="event-log">
        <h2>Event Log</h2>
        <div className="empty-state">
          No events yet. Submit an order to see the flow.
        </div>
      </div>
    );
  }

  return (
    <div className="event-log">
      <h2>Event Log</h2>
      <div className="event-list" ref={scrollRef}>
        {events.map((event) => (
          <div key={event.event_id} className={`event-item ${getEventClass(event.status)}`}>
            <div className="event-time">{formatTime(event.created_at)}</div>
            <div className="event-node">{event.node}</div>
            <div className="event-type">{event.event_type}</div>
            <div className="event-message">{event.message}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
