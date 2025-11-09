const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const state = require('./drawing-state');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Store active users (id: cursor_position)
const activeUsers = new Map();

// Serve all files from the 'client' directory
const clientPath = path.join(__dirname, '..', 'client');
app.use(express.static(clientPath));

// Main connection handler
io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);
  
  // Assign a color to the user
  const userColor = `hsl(${Math.random() * 360}, 100%, 75%)`;
  activeUsers.set(socket.id, { id: socket.id, color: userColor });

  // 1. Send the entire existing canvas history to the new user
  socket.emit('canvas_load', state.getFullHistory());

  // 2. Send the list of active users (including the new one)
  io.emit('update_users', Array.from(activeUsers.values()));

  // Handle a user starting a drawing path
  socket.on('draw_start', (data) => {
    // Broadcast to everyone *except* the sender
    socket.broadcast.emit('user_draw_start', { ...data, userId: socket.id });
  });

  // Handle a user actively drawing
  socket.on('drawing', (data) => {
    socket.broadcast.emit('user_drawing', { ...data, userId: socket.id });
  });

  // Handle a user finishing a path
  socket.on('draw_end', (pathData) => {
    // Add the completed path to the global history
    state.addPathToHistory(pathData);
    
    // **** THIS IS THE FIX ****
    // Broadcast the *committed* path to everyone *except* the sender
    // The sender already drew it locally (optimistic update)
    socket.broadcast.emit('user_draw_end', pathData);
  });

  // Handle cursor movement
  socket.on('cursor_move', (position) => {
    const userData = activeUsers.get(socket.id) || {};
    userData.position = position;
    activeUsers.set(socket.id, userData);
    // Broadcast cursor position to all other users
    socket.broadcast.emit('user_cursor', { userId: socket.id, position, color: userData.color });
  });

  // Handle Global Undo
  socket.on('undo', () => {
    if (state.undoLastPath()) {
      // Send the entire *new* history to *all* clients
      io.emit('canvas_load', state.getFullHistory());
    }
  });

  // Handle Global Redo
  socket.on('redo', () => {
    if (state.redoLastPath()) {
      // Send the entire *new* history to *all* clients
      io.emit('canvas_load', state.getFullHistory());
    }
  });

  // Handle user disconnection
  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
    activeUsers.delete(socket.id);
    // Notify everyone that a user left (and to remove their cursor)
    io.emit('user_leave', socket.id);
    io.emit('update_users', Array.from(activeUsers.values()));
  });
});

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});