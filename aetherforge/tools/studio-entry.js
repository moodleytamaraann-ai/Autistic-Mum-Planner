// Entry for the Motion Studio's AetherForge bundle (the page carries it as `var AF = ...`).
// Build: esbuild aetherforge/tools/studio-entry.js --bundle --format=iife --global-name=AF > bundle.js, then replace the script block that starts "var AF = ".
export { World, DT, RUNTIME_VERSION } from '../src/runtime/ScriptRuntime.js';
export { LIBRARY } from '../src/scripts/library.js';
export { BRAIN_RECORD } from '../src/scripts/brainRecord.js';
export { NEURAL_DB } from '../src/scripts/neuralDb.js';
