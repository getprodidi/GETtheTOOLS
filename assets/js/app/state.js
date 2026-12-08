// State that lives between page visits, in memory only.
let pendingFiles = [];
let pendingText = '';
let leaveHandlers = [];

export const state = {
  /** Files handed to the next tool, for example from the home page drop zone. */
  setFiles(files) {
    pendingFiles = [...files];
  },
  takeFiles() {
    const files = pendingFiles;
    pendingFiles = [];
    return files;
  },
  /** Text handed to the next tool from the home page "Paste text" dialog. */
  setText(text) {
    pendingText = text;
  },
  takeText() {
    const text = pendingText;
    pendingText = '';
    return text;
  },
  /** Registers a function to run when the visitor leaves the current page. */
  onLeave(fn) {
    leaveHandlers.push(fn);
  },
  leave() {
    const handlers = leaveHandlers;
    leaveHandlers = [];
    for (const fn of handlers) {
      try {
        fn();
      } catch (err) {
        console.error(err);
      }
    }
  },
};
