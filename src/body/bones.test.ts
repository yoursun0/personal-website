import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { applyHeadPose, deltaFromEuler, findHeadBone, headBoneRank } from "./bones.ts";
import { poseFromLandmarks, poseFromMatrixDelta, quaternionFromFacialMatrix } from "./facePose.ts";

test("head rank prefers Head over a neck joint", () => {
  assert.equal(headBoneRank("mixamorig:Head"), 0);
  assert.equal(headBoneRank("Skeleton_neck_joint_2"), 2);
  assert.ok((headBoneRank("mixamorig:Head") ?? 99) < (headBoneRank("Skeleton_neck_joint_2") ?? 99));
});

test("findHeadBone selects the distal neck when the rig has no head", () => {
  const root = new THREE.Group();
  const neck1 = new THREE.Group();
  neck1.name = "Skeleton_neck_joint_1";
  const neck2 = new THREE.Group();
  neck2.name = "Skeleton_neck_joint_2";
  neck1.add(neck2);
  root.add(neck1);
  assert.equal(findHeadBone(root), neck2);
});

test("findHeadBone prefers Head when both exist", () => {
  const root = new THREE.Group();
  const neck = new THREE.Group();
  neck.name = "Neck";
  const head = new THREE.Group();
  head.name = "Head";
  neck.add(head);
  root.add(neck);
  assert.equal(findHeadBone(root)?.name, "Head");
});

test("frontal landmarks sit near a neutral pose", () => {
  const landmarks = Array.from({ length: 300 }, () => ({ x: 0, y: 0, z: 0 }));
  landmarks[33] = { x: 0.4, y: 0.45, z: 0 };
  landmarks[263] = { x: 0.6, y: 0.45, z: 0 };
  landmarks[1] = { x: 0.5, y: 0.52, z: 0 };
  landmarks[10] = { x: 0.5, y: 0.3, z: 0 };
  landmarks[152] = { x: 0.5, y: 0.7, z: 0 };
  const pose = poseFromLandmarks(landmarks, true);
  assert.ok(pose);
  assert.ok(Math.abs(pose.yaw) < 1e-6);
  assert.ok(Math.abs(pose.pitch) < 1e-6);
  assert.ok(Math.abs(pose.roll) < 1e-6);
});

test("nose moving image-right yaws negative when mirrored", () => {
  const landmarks = Array.from({ length: 300 }, () => ({ x: 0, y: 0, z: 0 }));
  landmarks[33] = { x: 0.4, y: 0.45, z: 0 };
  landmarks[263] = { x: 0.6, y: 0.45, z: 0 };
  landmarks[1] = { x: 0.55, y: 0.52, z: 0 };
  landmarks[10] = { x: 0.5, y: 0.3, z: 0 };
  landmarks[152] = { x: 0.5, y: 0.7, z: 0 };
  const pose = poseFromLandmarks(landmarks, true);
  assert.ok(pose);
  assert.ok(pose.yaw < -0.3);
});

test("identity facial matrix delta is a zero pose", () => {
  const neutral = new THREE.Quaternion();
  const pose = poseFromMatrixDelta(neutral, neutral.clone(), true);
  assert.ok(Math.abs(pose.yaw) < 1e-6);
  assert.ok(Math.abs(pose.pitch) < 1e-6);
  assert.ok(Math.abs(pose.roll) < 1e-6);
});

test("facial matrix yaw is mirrored", () => {
  const neutral = new THREE.Quaternion();
  const current = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.25);
  const pose = poseFromMatrixDelta(neutral, current, true);
  assert.ok(Math.abs(pose.yaw - -0.25) < 1e-3);
});

test("a 4x4 identity matrix decomposes to a unit quaternion", () => {
  const quaternion = quaternionFromFacialMatrix(new THREE.Matrix4().identity().toArray());
  assert.ok(quaternion);
  assert.ok(Math.abs(quaternion.w - 1) < 1e-6);
});

test("applyHeadPose keeps the bind rotation when the delta is identity", () => {
  const parent = new THREE.Group();
  parent.rotation.y = 0.4;
  const bone = new THREE.Group();
  bone.name = "Head";
  bone.rotation.x = 0.2;
  parent.add(bone);
  parent.updateMatrixWorld(true);
  const rest = bone.quaternion.clone();
  applyHeadPose(bone, rest, new THREE.Quaternion());
  assert.ok(bone.quaternion.angleTo(rest) < 1e-6);
});

test("applyHeadPose composes a world yaw on top of the bind pose", () => {
  const bone = new THREE.Group();
  bone.name = "Head";
  const rest = bone.quaternion.clone();
  const delta = deltaFromEuler(0.3, 0, 0);
  applyHeadPose(bone, rest, delta);
  assert.ok(Math.abs(bone.quaternion.angleTo(delta) - 0) < 1e-6);
});
