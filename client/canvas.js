class DrawingCanvas {
  constructor(canvasEl, options = {}) {
    this.canvas = canvasEl;
    this.context = this.canvas.getContext('2d');
    
    this.options = {
      color: options.color || '#000000',
      strokeWidth: options.strokeWidth || 5,
      fillStyle: options.fillStyle || 'outline'
    };

    this.isDrawing = false;
    this.currentPath = [];
    this.remotePaths = new Map();
  }

  setOption(key, value) {
    this.options[key] = value;
  }
  
  getOptions() {
    return this.options;
  }

  getElement() {
    return this.canvas;
  }
  
  getContext() {
    return this.context;
  }

  startPath(point) {
    this.isDrawing = true;
    this.currentPath = [point];
  }

  updatePath(point) {
    if (!this.isDrawing) return null;
    this.currentPath.push(point);
    if (this.currentPath.length < 2) return null;
    return point;
  }

  endPath() {
    this.isDrawing = false;
    const pathData = {
      type: 'path',
      color: this.options.color,
      width: this.options.strokeWidth,
      points: this.currentPath,
    };
    this.currentPath = [];
    return pathData;
  }

  getCurrentPath() {
    return this.currentPath;
  }
  
  startRemotePath(data) {
    this.remotePaths.set(data.userId, {
      color: data.color,
      width: data.width,
      points: [{x: data.x, y: data.y}]
    });
  }

  updateRemotePath(data) {
    const path = this.remotePaths.get(data.userId);
    if (!path) return;
    
    path.points.push({x: data.x, y: data.y});

    if (path.points.length < 2) return;
    
    const p1 = path.points[path.points.length - 2];
    const p2 = path.points[path.points.length - 1];
    
    this.drawSegment(p1, p2, path.color, path.width);
  }

  endRemotePath(userId) {
    this.remotePaths.delete(userId);
  }
  
  redrawFromHistory(history) {
    history.forEach(item => {
      switch (item.type) {
        case 'path':
          this.drawPath(item);
          break;
        case 'rect':
          this.drawRect(item);
          break;
        case 'line':
          this.drawLine(item);
          break;
        case 'ellipse':
          this.drawEllipse(item);
          break;
        case 'text':
          this.drawText(item);
          break;
        default:
          console.warn('Unknown history item type:', item);
      }
    });
  }

  drawPath(path) {
    if (path.points.length < 2) return;
    
    this.context.beginPath();
    this.context.strokeStyle = path.color;
    this.context.lineWidth = path.width;
    this.context.lineCap = 'round';
    this.context.lineJoin = 'round';

    this.context.moveTo(path.points[0].x, path.points[0].y);
    for (let i = 1; i < path.points.length; i++) {
      this.context.lineTo(path.points[i].x, path.points[i].y);
    }
    this.context.stroke();
  }

  drawSegment(p1, p2, color, width) {
    this.context.beginPath();
    this.context.strokeStyle = color;
    this.context.lineWidth = width;
    this.context.lineCap = 'round';
    this.context.lineJoin = 'round';
    this.context.moveTo(p1.x, p1.y);
    this.context.lineTo(p2.x, p2.y);
    this.context.stroke();
  }

  drawRect(rect) {
    this.context.beginPath();
    this.context.rect(rect.x, rect.y, rect.width, rect.height);
    this.applyFillAndStroke(rect.fillStyle, rect.color, rect.strokeWidth);
  }

  drawLine(line) {
    this.context.beginPath();
    this.context.strokeStyle = line.color;
    this.context.lineWidth = line.width;
    this.context.lineCap = 'round';
    this.context.moveTo(line.start.x, line.start.y);
    this.context.lineTo(line.end.x, line.end.y);
    this.context.stroke();
  }
  
  drawEllipse(ellipse) {
    this.context.beginPath();
    this.context.ellipse(ellipse.cx, ellipse.cy, ellipse.rx, ellipse.ry, 0, 0, 2 * Math.PI);
    this.applyFillAndStroke(ellipse.fillStyle, ellipse.color, ellipse.strokeWidth);
  }

  drawText(text) {
    this.context.fillStyle = text.color;
    this.context.font = `${text.size}px sans-serif`;
    this.context.textBaseline = 'top'; 
    this.context.fillText(text.content, text.x, text.y);
  }

  applyFillAndStroke(fillStyle, color, strokeWidth) {
    if (fillStyle === 'fill' || fillStyle === 'both') {
      this.context.fillStyle = color;
      this.context.fill();
    }
    if (fillStyle === 'outline' || fillStyle === 'both') {
      this.context.strokeStyle = color;
      this.context.lineWidth = strokeWidth;
      this.context.stroke();
    }
  }
}