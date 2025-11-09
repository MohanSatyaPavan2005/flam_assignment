document.addEventListener('DOMContentLoaded', () => {

  // --- 1. Get DOM Elements ---
  const canvasEl = document.getElementById('drawing-canvas');
  const canvasContainer = document.querySelector('.canvas-container');
  const ctx = canvasEl.getContext('2d');
  
  const toolRadios = document.querySelectorAll('input[name="tool"]');
  const colorPicker = document.getElementById('color');
  
  const strokeWidthSlider = document.getElementById('strokeWidth');
  const fillStyleSelect = document.getElementById('fillStyle');
  const strokeWidthGroup = document.getElementById('stroke-width-group');
  const fillStyleGroup = document.getElementById('fill-style-group');
  
  const undoButton = document.getElementById('undo');
  const redoButton = document.getElementById('redo');
  const userList = document.getElementById('users');
  const cursorsContainer = document.getElementById('cursors-container');
  const zoomLevelLabel = document.getElementById('zoom-level');

  // --- 2. State & Initialization ---
  
  let currentTool = 'brush';
  let isDrawing = false;
  let isPanning = false;
  let shiftKey = false;
  let startPos = { x: 0, y: 0 };
  let currentHistory = [];
  
  const remoteCursors = new Map();
  
  let zoom = 1;
  let pan = { x: 0, y: 0 };
  let panStart = { x: 0, y: 0 };

  const mainCanvas = new DrawingCanvas(canvasEl, {
    color: colorPicker.value,
    strokeWidth: strokeWidthSlider.value,
    fillStyle: fillStyleSelect.value
  });

  // --- 3. UI Event Listeners ---
  
  toolRadios.forEach(radio => {
    radio.addEventListener('change', (e) => {
      currentTool = e.target.value;
      if (currentTool === 'eraser') {
        currentTool = 'brush';
        mainCanvas.setOption('color', '#1e1e1e'); // Background color
      } else if (currentTool === 'brush') {
         mainCanvas.setOption('color', colorPicker.value);
      }
      updateToolOptionsUI();
    });
  });

  colorPicker.addEventListener('change', (e) => {
    mainCanvas.setOption('color', e.target.value);
    if (document.getElementById('tool-brush').checked) {
      currentTool = 'brush';
    }
  });
  strokeWidthSlider.addEventListener('input', (e) => {
    mainCanvas.setOption('strokeWidth', e.target.value);
  });
  fillStyleSelect.addEventListener('change', (e) => {
    mainCanvas.setOption('fillStyle', e.target.value);
  });

  function updateToolOptionsUI() {
    strokeWidthGroup.style.display = 'none';
    fillStyleGroup.style.display = 'none';
    
    if (currentTool === 'brush' || currentTool === 'line') {
      strokeWidthGroup.style.display = 'flex';
    } else if (currentTool === 'rect' || currentTool === 'ellipse') {
      strokeWidthGroup.style.display = 'flex';
      fillStyleGroup.style.display = 'flex';
    }
  }
  updateToolOptionsUI();

  undoButton.addEventListener('click', () => { socketClient.emitUndo(); });
  redoButton.addEventListener('click', () => { socketClient.emitRedo(); });

  // --- 4. Zoom & Pan Logic ---

  canvasEl.addEventListener('wheel', (e) => {
    e.preventDefault();
    
    const mousePos = getMousePos(e);
    const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
    
    pan.x = mousePos.x + (pan.x - mousePos.x) * zoomFactor;
    pan.y = mousePos.y + (pan.y - mousePos.y) * zoomFactor;
    zoom *= zoomFactor;
    zoom = Math.max(0.1, Math.min(zoom, 10));
    
    updateZoomLabel();
    
    ctx.save();
    redrawCanvas();
    ctx.restore();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !isPanning) {
      isPanning = true;
      canvasContainer.style.cursor = 'grab';
    }
    if (e.key === 'Shift') { shiftKey = true; }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      isPanning = false;
      canvasContainer.style.cursor = 'default';
    }
     if (e.key === 'Shift') { shiftKey = false; }
  });
  
  function updateZoomLabel() {
    zoomLevelLabel.textContent = `${(zoom * 100).toFixed(0)}%`;
  }

  // --- 5. Canvas Mouse Event Listeners ---

  canvasEl.addEventListener('mousedown', (e) => {
    if (isPanning) {
      canvasContainer.style.cursor = 'grabbing';
      panStart = { x: e.clientX, y: e.clientY };
      return;
    }
    
    startPos = getMousePos(e);
    isDrawing = true;
    
    if (currentTool === 'brush') {
      mainCanvas.startPath(startPos);
      const options = mainCanvas.getOptions();
      socketClient.emitDrawStart({ ...startPos, color: options.color, width: options.strokeWidth });
    } else if (currentTool === 'text') {
      isDrawing = false;
      createTextTextInput(startPos);
    }
  });

  canvasEl.addEventListener('mousemove', (e) => {
    const pos = getMousePos(e);
    socketClient.emitCursorMove(pos);
    
    if (isPanning && !isDrawing) {
      pan.x += e.clientX - panStart.x;
      pan.y += e.clientY - panStart.y;
      panStart = { x: e.clientX, y: e.clientY };
      
      ctx.save();
      redrawCanvas();
      ctx.restore();
      return;
    }

    if (!isDrawing) return;

    // This is the correct, unified render loop
    ctx.save();
    
    redrawCanvas();
    
    const options = mainCanvas.getOptions();
    
    switch (currentTool) {
      case 'brush':
        const point = mainCanvas.updatePath(pos);
        if (point) {
          socketClient.emitDrawing(point);
        }
        mainCanvas.drawPath({
          color: options.color,
          width: options.strokeWidth,
          points: mainCanvas.getCurrentPath()
        });
        break;
      case 'line':
        mainCanvas.drawLine({ start: startPos, end: pos, color: options.color, width: options.strokeWidth });
        break;
      case 'rect':
        mainCanvas.drawRect(getRectData(startPos, pos, options));
        break;
      case 'ellipse':
        mainCanvas.drawEllipse(getEllipseData(startPos, pos, options));
        break;
    }
    
    ctx.restore();
  });

  canvasEl.addEventListener('mouseup', (e) => {
    if (isPanning) {
      canvasContainer.style.cursor = 'grab';
    }
    
    if (!isDrawing) return;
    
    const pos = getMousePos(e);
    isDrawing = false;
    let data = null;
    const options = mainCanvas.getOptions();

    switch (currentTool) {
      case 'brush':
        data = mainCanvas.endPath();
        break;
      case 'line':
        data = { type: 'line', start: startPos, end: pos, color: options.color, width: options.strokeWidth };
        break;
      case 'rect':
        data = getRectData(startPos, pos, options);
        break;
      case 'ellipse':
        data = getEllipseData(startPos, pos, options);
        break;
    }
    
    if (data && (data.width > 0 || data.height > 0 || data.points || data.type === 'line' || data.type === 'text')) {
      // **** THIS IS THE FIX ****
      // 1. Add to our *local* history immediately.
      currentHistory.push(data);

      // 2. Redraw our *local* canvas immediately.
      ctx.save();
      redrawCanvas();
      ctx.restore();
      
      // 3. Send the data to the server for everyone else.
      socketClient.emitDrawEnd(data);
    } else {
      // No drawing was made (e.g., a 0-pixel rect), so just clear the preview.
      ctx.save();
      redrawCanvas();
      ctx.restore();
    }
  });

  canvasEl.addEventListener('mouseleave', (e) => {
    if (isDrawing && currentTool === 'brush') {
      const pathData = mainCanvas.endPath();
      // **** THIS IS THE FIX (applied here too) ****
      currentHistory.push(pathData);
      ctx.save();
      redrawCanvas();
      ctx.restore();
      socketClient.emitDrawEnd(pathData);
    }
    isDrawing = false;
  });

  // --- 6. Coordinate and Drawing Helpers ---

  function getMousePos(e) {
    const rect = canvasEl.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left - pan.x) / zoom,
      y: (e.clientY - rect.top - pan.y) / zoom
    };
  }

  function getRectData(start, end, options) {
    return {
      type: 'rect',
      x: Math.min(start.x, end.x),
      y: Math.min(start.y, end.y),
      width: Math.abs(start.x - end.x),
      height: Math.abs(start.y - end.y),
      color: options.color,
      strokeWidth: options.strokeWidth,
      fillStyle: options.fillStyle
    };
  }

  function getEllipseData(start, end, options) {
    let rx = Math.abs(start.x - end.x) / 2;
    let ry = Math.abs(start.y - end.y) / 2;
    if (shiftKey) { rx = ry = Math.max(rx, ry); }
    
    return {
      type: 'ellipse',
      cx: start.x + (end.x - start.x) / 2,
      cy: start.y + (end.y - start.y) / 2,
      rx: rx,
      ry: ry,
      color: options.color,
      strokeWidth: options.strokeWidth,
      fillStyle: options.fillStyle
    };
  }
  
  function redrawCanvas() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
    ctx.translate(pan.x, pan.y);
    ctx.scale(zoom, zoom);
    mainCanvas.redrawFromHistory(currentHistory);
  }

  function resizeCanvas() {
    canvasEl.width = window.innerWidth;
    canvasEl.height = window.innerHeight;
    
    ctx.save();
    redrawCanvas();
    ctx.restore();
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // --- 7. Text Tool Function ---

  function createTextTextInput(pos) {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'text-input-overlay';
    
    const rect = canvasEl.getBoundingClientRect();
    const screenX = pos.x * zoom + pan.x + rect.left;
    const screenY = pos.y * zoom + pan.y + rect.top;

    input.style.left = `${screenX}px`;
    input.style.top = `${screenY}px`;
    
    const options = mainCanvas.getOptions();
    input.style.color = options.color;
    
    const fontSize = (options.strokeWidth * 4) * zoom;
    input.style.fontSize = `${fontSize}px`;
    input.style.lineHeight = `${fontSize}px`;
    
    document.body.appendChild(input);
    input.focus();

    const finalizeText = () => {
      if (input.value) {
        const textData = {
          type: 'text',
          content: input.value,
          x: pos.x,
          y: pos.y,
          color: options.color,
          size: options.strokeWidth * 4
        };
        // **** THIS IS THE FIX (applied here too) ****
        currentHistory.push(textData);
        ctx.save();
        redrawCanvas();
        ctx.restore();
        socketClient.emitDrawEnd(textData);
      }
      if (document.body.contains(input)) {
        document.body.removeChild(input);
      }
    };
    
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') finalizeText();
      if (e.key === 'Escape') { input.value = ''; finalizeText(); }
    });
    input.addEventListener('blur', finalizeText);
  }

  // --- 8. WebSocket Event Handlers ---

  socketClient.on('canvas_load', (history) => {
    currentHistory = history;
    
    ctx.save();
    redrawCanvas();
    ctx.restore();
  });

  socketClient.on('user_draw_start', (data) => {
    mainCanvas.startRemotePath(data);
  });

  socketClient.on('user_drawing', (data) => {
    mainCanvas.updateRemotePath(data);
  });

  // This handler is now ONLY for *other* users' drawings.
  socketClient.on('user_draw_end', (item) => {
    currentHistory.push(item);
    
    ctx.save();
    redrawCanvas();
    ctx.restore();
  });
  
  socketClient.on('user_cursor', (data) => {
    let cursorEl = remoteCursors.get(data.userId);
    if (!cursorEl) {
      cursorEl = document.createElement('div');
      cursorEl.className = 'cursor';
      cursorEl.style.backgroundColor = data.color;
      cursorsContainer.appendChild(cursorEl);
      remoteCursors.set(data.userId, cursorEl);
    }
    
    const rect = canvasEl.getBoundingClientRect();
    const screenX = data.position.x * zoom + pan.x + rect.left;
    const screenY = data.position.y * zoom + pan.y + rect.top;
    
    cursorEl.style.transform = `translate(${screenX}px, ${screenY}px)`;
  });

  socketClient.on('user_leave', (userId) => {
    const cursorEl = remoteCursors.get(userId);
    if (cursorEl) {
      cursorEl.remove();
      remoteCursors.delete(userId);
    }
  });
  
  socketClient.on('update_users', (users) => {
    userList.innerHTML = '';
    users.forEach(user => {
      const li = document.createElement('li');
      li.textContent = `User ${user.id ? user.id.substring(0, 5) : '...'}`;
      li.style.color = user.color;
      userList.appendChild(li);
    });
  });

});