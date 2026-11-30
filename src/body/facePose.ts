import * as THREE from "three";

export interface HeadPose {
  yaw: number;
  pitch: number;
  roll: number;
}

export interface FacePoint {
  x: number;
  y: number;
  z?: number;
}

/** MediaPipe Face Landmarker topology indices used for the head pose. */
export const FACE_POINTS = {
  nose: 1,
  forehead: 10,
  chin: 152,
  leftEyeOuter: 33,
  rightEyeOuter: 263,
} as const;

const LIMITS = { yaw: 0.9, pitch: 0.55, roll: 0.55 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampPose(pose: HeadPose): HeadPose {
  return {
    yaw: clamp(pose.yaw, -LIMITS.yaw, LIMITS.yaw),
    pitch: clamp(pose.pitch, -LIMITS.pitch, LIMITS.pitch),
    roll: clamp(pose.roll, -LIMITS.roll, LIMITS.roll),
  };
}

export function lerpPose(current: HeadPose, target: HeadPose, alpha: number): HeadPose {
  return {
    yaw: current.yaw + (target.yaw - current.yaw) * alpha,
    pitch: current.pitch + (target.pitch - current.pitch) * alpha,
    roll: current.roll + (target.roll - current.roll) * alpha,
  };
}

/**
 * Yaw, pitch, and roll from a frontal face.
 * Image +x is right and +y is down, matching a raw webcam frame.
 * `mirror` flips yaw and roll so the rig matches a mirrored preview:
 * the subject turns to their right, and the model turns to screen-right.
 */
export function poseFromLandmarks(landmarks: FacePoint[], mirror = true): HeadPose | null {
  const nose = landmarks[FACE_POINTS.nose];
  const forehead = landmarks[FACE_POINTS.forehead];
  const chin = landmarks[FACE_POINTS.chin];
  const left = landmarks[FACE_POINTS.leftEyeOuter];
  const right = landmarks[FACE_POINTS.rightEyeOuter];
  if (!nose || !forehead || !chin || !left || !right) return null;

  const eyeDist = Math.hypot(right.x - left.x, right.y - left.y);
  const faceH = Math.abs(chin.y - forehead.y);
  if (eyeDist < 1e-4 || faceH < 1e-4) return null;

  const midX = (left.x + right.x) / 2;
  const noseAlongFace = (nose.y - forehead.y) / faceH;
  const mirrorSign = mirror ? -1 : 1;
  const yaw = mirrorSign * ((nose.x - midX) / eyeDist) * 1.6;
  const pitch = -(noseAlongFace - 0.55) * 1.8;
  const roll = mirrorSign * Math.atan2(right.y - left.y, right.x - left.x);
  return clampPose({ yaw, pitch, roll });
}

/** Column-major 4x4 facial transformation matrix from Face Landmarker. */
export function quaternionFromFacialMatrix(data: ArrayLike<number>): THREE.Quaternion | null {
  if (data.length !== 16) return null;
  const matrix = new THREE.Matrix4().fromArray(Array.from(data));
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  matrix.decompose(position, quaternion, scale);
  if (quaternion.lengthSq() < 1e-8) return null;
  return quaternion.normalize();
}

/**
 * Rotation relative to a neutral facial matrix.
 * MediaPipe's matrix is right-handed: +X to the face's right, +Y up,
 * +Z out of the face toward the camera. Yaw around Y is mirrored so it
 * matches the mirrored preview, same as `poseFromLandmarks`.
 */
export function poseFromMatrixDelta(
  neutral: THREE.Quaternion,
  current: THREE.Quaternion,
  mirror = true,
): HeadPose {
  const delta = neutral.clone().invert().multiply(current);
  const euler = new THREE.Euler().setFromQuaternion(delta, "YXZ");
  const mirrorSign = mirror ? -1 : 1;
  return clampPose({
    yaw: mirrorSign * euler.y,
    pitch: euler.x,
    roll: mirrorSign * euler.z,
  });
}
