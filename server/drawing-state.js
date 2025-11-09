// A simple state manager for our drawing history.

// This stack holds all the "committed" drawing paths.
// Each element is a path object (e.g., { color, width, points: [...] })
const historyStack = [];

// This stack holds undone paths, for the "redo" feature.
const redoStack = [];

/**
 * Adds a new, completed path to the history.
 * A "path" is a complete drawing stroke (e.g., from mousedown to mouseup).
 * @param {object} pathData - The path object to add.
 */
function addPathToHistory(pathData) {
  historyStack.push(pathData);
  // A new action clears the redo stack.
  redoStack.length = 0;
}

/**
 * Performs a global "Undo" operation.
 * Moves the last path from the history stack to the redo stack.
 * @returns {boolean} - True if an undo was possible, false otherwise.
 */
function undoLastPath() {
  if (historyStack.length === 0) {
    return false; // Nothing to undo
  }
  const undonePath = historyStack.pop();
  redoStack.push(undonePath);
  return true;
}

/**
 * Performs a global "Redo" operation.
 * Moves the last path from the redo stack back to the history stack.
 * @returns {boolean} - True if a redo was possible, false otherwise.
 */
function redoLastPath() {
  if (redoStack.length === 0) {
    return false; // Nothing to redo
  }
  const redonePath = redoStack.pop();
  historyStack.push(redonePath);
  return true;
}

/**
 * @returns {Array} - The complete history of paths.
 */
function getFullHistory() {
  return historyStack;
}

module.exports = {
  addPathToHistory,
  undoLastPath,
  redoLastPath,
  getFullHistory,
};