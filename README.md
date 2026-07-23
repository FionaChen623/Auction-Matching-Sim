# Brokerage Order Flow Visualizer

券商报单链路可视化教学 Demo

## 项目目标

模拟订单从客户、接入网关、OMS、风控、柜台队列、交易所模拟器到成交回报的完整流转过程。前端用 React Flow 展示节点状态变化，并实时显示事件日志。

## 技术栈

- **后端**: Python, FastAPI, SQLite, SQLAlchemy, Redis, WebSocket
- **前端**: React, Vite, TypeScript, React Flow

## 运行方式

### 1. 启动 Redis

```bash
docker compose up -d redis
```

### 2. 启动后端服务

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 3. 启动 Worker

另开终端：

```bash
cd backend
python worker.py
```

### 4. 启动前端

```bash
cd frontend
npm install
npm run dev
```

### 5. 访问应用

打开 http://localhost:5173

## 测试用例

### 测试 1: BUY 订单成交

提交订单：
- account_id: A001
- symbol: 600519
- side: BUY
- price: 1801
- quantity: 100

预期：订单 FILLED，所有节点变绿

### 测试 2: 风控拒绝

提交订单：
- account_id: A001
- symbol: 600519
- side: BUY
- price: 1801
- quantity: 100000

预期：RISK_REJECTED，Risk Engine 节点变红

### 测试 3: 交易所拒绝

提交订单：
- account_id: A001
- symbol: 600519
- side: BUY
- price: 1700
- quantity: 100

预期：先通过风控，在交易所模拟器被 EXCHANGE_REJECTED

### 测试 4: Replay 功能

点击 Replay 按钮，重新播放订单事件

## 项目结构

```
brokerage-order-flow-visualizer/
├── docker-compose.yml
├── backend/
│   ├── requirements.txt
│   ├── worker.py
│   └── app/
│       ├── main.py
│       ├── database.py
│       ├── models.py
│       ├── schemas.py
│       ├── seed.py
│       ├── order_service.py
│       ├── risk_engine.py
│       ├── event_service.py
│       ├── queue_service.py
│       └── websocket_manager.py
└── frontend/
    ├── package.json
    ├── index.html
    ├── vite.config.ts
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── api.ts
        ├── types.ts
        ├── FlowCanvas.tsx
        ├── OrderForm.tsx
        ├── EventLog.tsx
        └── styles.css
```
