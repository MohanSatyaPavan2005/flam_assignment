// This file manages all WebSocket communication.

// We wrap the socket logic in a class to make it easy to manage
// and to pass events to the canvas and main modules.
class WebSocketClient {
  constructor() {
    // Connect to the server
    // 'io()' is globally available after including the /socket.io/socket.io.js script
    this.socket = io();

    // Custom event listeners
    this.eventListeners = {
      canvas_load: [],
      user_draw_start: [],
      user_drawing: [],
      user_draw_end: [],
      user_cursor: [],
      user_leave: [],
      update_users: [],
    };

    // Register socket.io event handlers
    this.socket.on('canvas_load', (history) => {
      this.trigger('canvas_load', history);
    });

    this.socket.on('user_draw_start', (data) => {
      this.trigger('user_draw_start', data);
    });

    this.socket.on('user_drawing', (data) => {
      this.trigger('user_drawing', data);
    });

    this.socket.on('user_draw_end', (path) => {
      this.trigger('user_draw_end', path);
    });
    
    this.socket.on('user_cursor', (data) => {
      this.trigger('user_cursor', data);
    });

    this.socket.on('user_leave', (userId) => {
      this.trigger('user_leave', userId);
    });
    
    this.socket.on('update_users', (users) => {
      this.trigger('update_users', users);
    });
  }

  // --- Emitters (Client -> Server) ---

  emitDrawStart(data) {
    this.socket.emit('draw_start', data);
  }

  emitDrawing(data) {
    this.socket.emit('drawing', data);
  }

  emitDrawEnd(pathData) {
    this.socket.emit('draw_end', pathData);
  }
  
  emitCursorMove(position) {
    this.socket.emit('cursor_move', position);
  }

  emitUndo() {
    this.socket.emit('undo');
  }

  emitRedo() {
    this.socket.emit('redo');
  }

  // --- Custom Event Listener System (Server -> Client) ---

  /**
   * Register a callback for a specific event
   * @param {string} eventName - The name of the event
   * @param {function} callback - The function to call
   */
  on(eventName, callback) {
    if (this.eventListeners[eventName]) {
      this.eventListeners[eventName].push(callback);
    }
  }

  /**
   * Internal function to trigger all callbacks for an event
   * @param {string} eventName - The name of the event
   * @param {*} data - The data to pass to the callbacks
   */
  trigger(eventName, data) {
    if (this.eventListeners[eventName]) {
      this.eventListeners[eventName].forEach(callback => callback(data));
    }
  }
}

// Create a single instance to be used by the application
const socketClient = new WebSocketClient();