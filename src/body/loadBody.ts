import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { assetUrl } from "./faceTracker.ts";
import { findHeadBone } from "./bones.ts";

export type BodySource = "user" | "sample" | "procedural";

export interface LoadedBody {
  root: THREE.Object3D;
  head: THREE.Object3D;
  source: BodySource;
  headName: string;
}

const USER_MODEL = "models/body.glb";
const SAMPLE_MODEL = "models/cesium-man.glb";

async function modelAvailable(url: string): Promise<boolean> {
  try {
    const response = await fetch(url);
    if (!response.ok) return false;
    const type = response.headers.get("content-type") || "";
    return !type.includes("text/html");
  } catch {
    return false;
  }
}

/**
 * Lays a standing rig on its back so an overhead camera sees the front,
 * with the head toward -Z. A rig that is already horizontal is left alone.
 */
function laySupine(root: THREE.Object3D, head: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  const headPosition = new THREE.Vector3();
  const rootPosition = new THREE.Vector3();
  head.getWorldPosition(headPosition);
  root.getWorldPosition(rootPosition);
  const offset = headPosition.sub(rootPosition);
  const standing = Math.abs(offset.y) > Math.abs(offset.x) && Math.abs(offset.y) > Math.abs(offset.z);
  if (!standing) return;
  root.rotateX(-Math.PI / 2);
  root.updateMatrixWorld(true);
}

async function loadGltf(url: string): Promise<THREE.Object3D> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  return gltf.scene;
}

function proceduralBody(): THREE.Object3D {
  const material = (color: number) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.04 });
  const bone = (name: string) => {
    const object = new THREE.Group();
    object.name = name;
    return object;
  };
  const box = (color: number, width: number, height: number, depth: number, y: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material(color));
    mesh.position.y = y;
    mesh.castShadow = false;
    return mesh;
  };

  const root = new THREE.Group();
  root.name = "ProceduralBody";
  const hips = bone("Hips");
  hips.position.y = 0.95;
  const spine = bone("Spine");
  spine.position.y = 0.15;
  const chest = bone("Chest");
  chest.position.y = 0.28;
  const neck = bone("Neck");
  neck.position.y = 0.28;
  const head = bone("Head");
  head.position.y = 0.12;

  hips.add(box(0xc5d0dc, 0.34, 0.18, 0.2, 0.02));
  spine.add(box(0xd5dde6, 0.28, 0.26, 0.18, 0.12));
  chest.add(box(0xe4ebf2, 0.42, 0.28, 0.2, 0.12));
  neck.add(box(0xd7c4b4, 0.1, 0.12, 0.1, 0.06));
  head.add(box(0xe7d3c3, 0.22, 0.26, 0.2, 0.16));
  const nose = box(0xc9a892, 0.05, 0.05, 0.06, 0.16);
  nose.position.z = 0.12;
  head.add(nose);

  const arm = (side: 1 | -1, name: string) => {
    const upper = bone(name);
    upper.position.set(side * 0.26, 0.22, 0);
    upper.add(box(0xd5dde6, 0.08, 0.28, 0.08, -0.16));
    const lower = bone(`${name}Lower`);
    lower.position.y = -0.3;
    lower.add(box(0xe7d3c3, 0.07, 0.26, 0.07, -0.14));
    upper.add(lower);
    chest.add(upper);
  };
  arm(-1, "UpperArmL");
  arm(1, "UpperArmR");

  const leg = (side: 1 | -1, name: string) => {
    const upper = bone(name);
    upper.position.set(side * 0.1, -0.02, 0);
    upper.add(box(0xb7c3d1, 0.12, 0.4, 0.12, -0.22));
    const lower = bone(`${name}Lower`);
    lower.position.y = -0.42;
    lower.add(box(0xc5d0dc, 0.1, 0.38, 0.1, -0.2));
    upper.add(lower);
    hips.add(upper);
  };
  leg(-1, "UpperLegL");
  leg(1, "UpperLegR");

  chest.add(neck);
  neck.add(head);
  spine.add(chest);
  hips.add(spine);
  root.add(hips);
  root.updateMatrixWorld(true);
  return root;
}

export async function loadBody(): Promise<LoadedBody> {
  const userUrl = assetUrl(USER_MODEL);
  const sampleUrl = assetUrl(SAMPLE_MODEL);
  let root: THREE.Object3D;
  let source: BodySource;

  if (await modelAvailable(userUrl)) {
    root = await loadGltf(userUrl);
    source = "user";
  } else if (await modelAvailable(sampleUrl)) {
    root = await loadGltf(sampleUrl);
    source = "sample";
  } else {
    root = proceduralBody();
    source = "procedural";
  }

  const head = findHeadBone(root);
  if (!head) {
    throw new Error("The body rig has no head or neck bone to drive.");
  }
  laySupine(root, head);
  return {
    root,
    head,
    source,
    headName: head.name,
  };
}
