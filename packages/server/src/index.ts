import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { createSocketServer } from './socket/socket-server.js';

const PORT = process.env.PORT || 3001;

const app = express();

app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:3000'],
}));

app.use(express.json());

// Health check endpoint
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

const httpServer = createServer(app);
createSocketServer(httpServer);

httpServer.listen(PORT, () => {
  console.log(`Durak server running on port ${PORT}`);
  console.log(`WebSocket server ready`);
});
