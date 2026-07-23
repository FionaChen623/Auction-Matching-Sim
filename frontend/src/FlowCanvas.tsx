import React, { useCallback, useEffect } from 'react';
import ReactFlow, {
  Background,
  Controls,
  Edge,
  Node,
  ReactFlowProvider,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { NodeStatus, NODE_LABELS } from './types';

interface FlowCanvasProps {
  nodeStatuses: Record<string, NodeStatus>;
  onNodeSelect?: (nodeId: string | null) => void;
}

const nodeColors: Record<NodeStatus, string> = {
  waiting: '#999',
  processing: '#3498db',
  passed: '#27ae60',
  rejected: '#e74c3c',
  finished: '#9b59b6',
};

const defaultNodes: Node[] = [
  { id: 'Client', position: { x: 400, y: 20 }, data: { label: NODE_LABELS.Client } },
  { id: 'API Gateway', position: { x: 400, y: 100 }, data: { label: NODE_LABELS['API Gateway'] } },
  { id: 'OMS', position: { x: 400, y: 180 }, data: { label: NODE_LABELS.OMS } },
  { id: 'Risk Engine', position: { x: 400, y: 260 }, data: { label: NODE_LABELS['Risk Engine'] } },
  { id: 'Redis Queue', position: { x: 400, y: 340 }, data: { label: NODE_LABELS['Redis Queue'] } },
  { id: 'Counter Processor', position: { x: 400, y: 420 }, data: { label: NODE_LABELS['Counter Processor'] } },
  { id: 'Exchange Simulator', position: { x: 400, y: 500 }, data: { label: NODE_LABELS['Exchange Simulator'] } },
  { id: 'Execution Report', position: { x: 400, y: 580 }, data: { label: NODE_LABELS['Execution Report'] } },
];

const defaultEdges: Edge[] = [
  { id: 'e1', source: 'Client', target: 'API Gateway' },
  { id: 'e2', source: 'API Gateway', target: 'OMS' },
  { id: 'e3', source: 'OMS', target: 'Risk Engine' },
  { id: 'e4', source: 'Risk Engine', target: 'Redis Queue' },
  { id: 'e5', source: 'Redis Queue', target: 'Counter Processor' },
  { id: 'e6', source: 'Counter Processor', target: 'Exchange Simulator' },
  { id: 'e7', source: 'Exchange Simulator', target: 'Execution Report' },
];

const CustomNode = ({ data, selected }: { data: { label: string }; selected?: boolean }) => {
  const [status, setStatus] = React.useState<NodeStatus>('waiting');

  useEffect(() => {
    const eventHandler = (event: Event) => {
      const customEvent = event as CustomEvent<{ nodeId: string; status: NodeStatus }>;
      if (customEvent.detail.nodeId === data.label) {
        setStatus(customEvent.detail.status);
      }
    };

    window.addEventListener('nodeStatusChange', eventHandler);
    return () => window.removeEventListener('nodeStatusChange', eventHandler);
  }, [data.label]);

  const color = nodeColors[status];

  return (
    <div
      style={{
        background: `linear-gradient(135deg, ${color}20 0%, ${color}10 100%)`,
        border: `2px solid ${color}`,
        borderRadius: '8px',
        padding: '12px 16px',
        fontSize: '13px',
        fontWeight: '600',
        color: '#333',
        minWidth: '120px',
        textAlign: 'center',
        boxShadow: selected ? '0 0 0 3px rgba(52, 152, 219, 0.5)' : '0 2px 8px rgba(0,0,0,0.1)',
        transition: 'all 0.3s ease',
        cursor: 'pointer',
      }}
    >
      <div style={{ marginBottom: '4px' }}>{data.label}</div>
      <div
        style={{
          fontSize: '10px',
          fontWeight: '500',
          color,
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
        }}
      >
        {status}
      </div>
    </div>
  );
};

const nodeTypes = {
  custom: CustomNode,
};

export default function FlowCanvas({ nodeStatuses, onNodeSelect }: FlowCanvasProps) {
  useEffect(() => {
    Object.entries(nodeStatuses).forEach(([nodeId, status]) => {
      window.dispatchEvent(
        new CustomEvent('nodeStatusChange', { detail: { nodeId, status } })
      );
    });
  }, [nodeStatuses]);

  const nodesWithType = defaultNodes.map((node) => ({
    ...node,
    type: 'custom',
  }));

  const onNodeClick = useCallback((event: React.MouseEvent, node: Node) => {
    onNodeSelect?.(node.id);
  }, [onNodeSelect]);

  const onPaneClick = useCallback(() => {
    onNodeSelect?.(null);
  }, [onNodeSelect]);

  return (
    <ReactFlowProvider>
      <div className="flow-container">
        <ReactFlow
          nodes={nodesWithType}
          edges={defaultEdges}
          nodeTypes={nodeTypes}
          onNodeClick={onNodeClick}
          onPaneClick={onPaneClick}
          fitView
          minZoom={0.5}
          maxZoom={2}
        >
          <Background />
          <Controls />
        </ReactFlow>
      </div>
    </ReactFlowProvider>
  );
}
