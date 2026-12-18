import { readFile } from 'node:fs/promises';
import path from 'node:path';

// Serve the Apache-2.0 MediaPipe runtime from the installed npm dependency.
// Keep filenames explicit so Next can trace both assets for production builds.
export async function GET(
  _: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  const { file } = await params;
  let body: Buffer;
  if (file === 'vision_wasm_internal.js') {
    body = await readFile(
      path.join(
        process.cwd(),
        'node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js',
      ),
    );
  } else if (file === 'vision_wasm_internal.wasm') {
    body = await readFile(
      path.join(
        process.cwd(),
        'node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm',
      ),
    );
  } else return new Response(null, { status: 404 });
  return new Response(new Uint8Array(body), {
    headers: {
      'Content-Type': file.endsWith('.js')
        ? 'application/javascript'
        : 'application/wasm',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  });
}
