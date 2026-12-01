import http from 'node:http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { setIO } from './utils/realtime.js';
import { seedDemoData } from './utils/seed.js';
import { Workspace } from './models/Workspace.js';

const app = createApp();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: [env.clientUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
  },
});

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Unauthorized'));
    const decoded = jwt.verify(token, env.jwtSecret);
    socket.userId = decoded.sub;
    next();
  } catch {
    next(new Error('Unauthorized'));
  }
});

io.on('connection', (socket) => {
  socket.join(`user:${socket.userId}`);

  socket.on('workspace:join', async (workspaceId) => {
    if (!workspaceId) return;
    try {
      const memberExists = await Workspace.exists({
        _id: workspaceId,
        'members.user': socket.userId,
      });
      if (memberExists) {
        socket.join(`workspace:${workspaceId}`);
      }
    } catch {
      // ignore invalid workspace ids
    }
  });

  socket.on('workspace:leave', (workspaceId) => {
    if (workspaceId) socket.leave(`workspace:${workspaceId}`);
  });
});

setIO(io);

async function bootstrap() {
  await connectDB();
  await seedDemoData();
  server.listen(env.port, () => {
    console.log(`Strata API + Socket.IO running on http://localhost:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

process.on('SIGINT', async () => {
  await disconnectDB();
  process.exit(0);
});
