import * as THREE from "three";

/**
 * Lower rank wins. Rigs in this project are expected to use a Head joint
 * when they have one. CesiumMan (the bundled stand-in) has no head joint;
 * its distal neck joint is the bone that turns the skull.
 */
const HEAD_PATTERNS: { test: RegExp; rank: number }[] = [
  { test: /(^|[:_./])head$/i, rank: 0 },
  { test: /head/i, rank: 1 },
  { test: /neck_joint_2$/i, rank: 2 },
  { test: /neck.*2$/i, rank: 3 },
  { test: /(^|[:_./])neck$/i, rank: 4 },
];

export function headBoneRank(name: string): number | null {
  const trimmed = name.trim();
  if (!trimmed) return null;
  let best: number | null = null;
  for (const pattern of HEAD_PATTERNS) {
    if (!pattern.test.test(trimmed)) continue;
    best = best === null ? pattern.rank : Math.min(best, pattern.rank);
  }
  return best;
}

/** Picks the skull joint. Prefers a Head bone, then the most distal neck. */
export function findHeadBone(root: THREE.Object3D): THREE.Object3D | null {
  let best: { bone: THREE.Object3D; rank: number; children: number } | null = null;
  root.traverse((obj) => {
    const rank = headBoneRank(obj.name);
    if (rank === null) return;
    const children = obj.children.length;
    if (
      !best ||
      rank < best.rank ||
      (rank === best.rank && children < best.children)
    ) {
      best = { bone: obj, rank, children };
    }
  });
  return best?.bone ?? null;
}

/**
 * Applies a world-space rotation on top of the bone's bind quaternion.
 * Translation stays at the bind pose so skinned vertices remain attached.
 */
export function applyHeadPose(
  bone: THREE.Object3D,
  restLocal: THREE.Quaternion,
  deltaWorld: THREE.Quaternion,
): void {
  const parentWorld = new THREE.Quaternion();
  bone.parent?.getWorldQuaternion(parentWorld);
  const restWorld = parentWorld.clone().multiply(restLocal);
  const targetWorld = deltaWorld.clone().multiply(restWorld);
  bone.quaternion.copy(parentWorld.clone().invert().multiply(targetWorld));
}

export function deltaFromEuler(
  yaw: number,
  pitch: number,
  roll: number,
): THREE.Quaternion {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, "YXZ"));
}
