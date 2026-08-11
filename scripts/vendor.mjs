// ---------------------------------------------------------------------------
// Vendor local runtime assets so the app works fully offline / in sandboxed
// previews (no CDN dependency):
//   1. Copies @mediapipe/tasks-vision WASM loaders into public/vendor/wasm
//   2. Downloads the face_landmarker model into public/models (if missing)
// Runs automatically via `postinstall`; safe to re-run anytime.
// ---------------------------------------------------------------------------
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url)) + '/..';
const wasmSrc = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const wasmDest = join(root, 'public', 'vendor', 'wasm');
const modelUrl =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const modelDest = join(root, 'public', 'models', 'face_landmarker.task');

mkdirSync(wasmDest, { recursive: true });
mkdirSync(dirname(modelDest), { recursive: true });

// 1) WASM files
let copied = 0;
for (const file of readdirSync(wasmSrc)) {
  const src = join(wasmSrc, file);
  if (!statSync(src).isFile()) continue;
  copyFileSync(src, join(wasmDest, file));
  copied++;
}
console.log(`[vendor] copied ${copied} Mediapipe WASM files -> public/vendor/wasm`);

// 2) Model
if (existsSync(modelDest) && statSync(modelDest).size > 1_000_000) {
  console.log('[vendor] face_landmarker.task already present');
} else {
  console.log('[vendor] downloading face_landmarker.task (~3.7 MB)...');
  const res = await fetch(modelUrl);
  if (!res.ok) throw new Error(`model download failed: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await import('node:fs/promises').then((f) => f.writeFile(modelDest, buf));
  console.log(`[vendor] saved ${(buf.length / 1e6).toFixed(1)} MB -> public/models/face_landmarker.task`);
}
