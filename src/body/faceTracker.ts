import {
  FaceLandmarker,
  FilesetResolver,
  type FaceLandmarkerResult,
} from "@mediapipe/tasks-vision";

export type { FaceLandmarker, FaceLandmarkerResult };

/** Vite `base` includes a trailing slash. */
export function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base}${path.replace(/^\//, "")}`;
}

/**
 * Loads Face Landmarker on the non-module `vision_wasm_internal` build.
 * `FilesetResolver.forVisionTasks(path, false)` resolves that pair
 * (`vision_wasm_internal.js` + `vision_wasm_internal.wasm`).
 */
export async function createFaceLandmarker(): Promise<FaceLandmarker> {
  const wasmBase = assetUrl("mediapipe/wasm").replace(/\/$/, "");
  const fileset = await FilesetResolver.forVisionTasks(wasmBase, false);
  if (!fileset.wasmLoaderPath.endsWith("/vision_wasm_internal.js")) {
    throw new Error(
      `Expected vision_wasm_internal.js, received ${fileset.wasmLoaderPath}`,
    );
  }
  if (!fileset.wasmBinaryPath.endsWith("/vision_wasm_internal.wasm")) {
    throw new Error(
      `Expected vision_wasm_internal.wasm, received ${fileset.wasmBinaryPath}`,
    );
  }
  return FaceLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: assetUrl("mediapipe/face_landmarker.task"),
      delegate: "CPU",
    },
    runningMode: "VIDEO",
    numFaces: 1,
    outputFacialTransformationMatrixes: true,
  });
}
