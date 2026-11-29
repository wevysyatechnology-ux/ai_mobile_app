// Runs at the top of the RN bundle, before any other module loads.
// Keep tiny and side-effect-only.

// three.js r150+ and react-reconciler sometimes call process.emitWarning,
// which Hermes doesn't implement.
const _proc = globalThis.process || (globalThis.process = {});
if (typeof _proc.emitWarning !== 'function') _proc.emitWarning = () => {};
if (typeof _proc.env !== 'object' || _proc.env === null) _proc.env = {};
if (typeof _proc.nextTick !== 'function') {
  _proc.nextTick = (fn, ...args) => setTimeout(() => fn(...args), 0);
}
