import { useEffect, useRef, useState } from "react";
import { RotateCcw, Video } from "lucide-react";
import * as THREE from "three";
import { applyHeadPose, deltaFromEuler } from "./bones.ts";
import {
  lerpPose,
  poseFromLandmarks,
  poseFromMatrixDelta,
  quaternionFromFacialMatrix,
  type HeadPose,
} from "./facePose.ts";
import { createFaceLandmarker, type FaceLandmarker } from "./faceTracker.ts";
import { loadBody, type BodySource } from "./loadBody.ts";

const ZERO_POSE: HeadPose = { yaw: 0, pitch: 0, roll: 0 };

function formatDegrees(radians: number): string {
  return `${Math.round(THREE.MathUtils.radToDeg(radians))}°`;
}

function sourceLabel(source: BodySource): string {
  if (source === "user") return "public/models/body.glb";
  if (source === "sample") return "CesiumMan sample — add public/models/body.glb to replace it";
  return "Built-in placeholder. The GLB files did not load.";
}

export default function BodyViewer() {
  const mountRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState("Loading the rig…");
  const [source, setSource] = useState<BodySource | null>(null);
  const [headName, setHeadName] = useState("");
  const [pose, setPose] = useState<HeadPose>(ZERO_POSE);
  const [cameraOn, setCameraOn] = useState(false);
  const [trackerReady, setTrackerReady] = useState(false);
  const resetNeutralRef = useRef(false);
  const resetViewRef = useRef(false);
  const startCameraRef = useRef<() => void>(() => {});

  useEffect(() => {
    const mount = mountRef.current;
    const video = videoRef.current;
    if (!mount || !video) return;

    let disposed = false;
    let frame = 0;
    let landmarker: FaceLandmarker | null = null;
    let stream: MediaStream | null = null;
    const smoothed: HeadPose = { ...ZERO_POSE };
    let neutral: THREE.Quaternion | null = null;
    let restLocal = new THREE.Quaternion();
    let head: THREE.Object3D | null = null;
    const screenUp = new THREE.Vector3(0, 0, -1);
    const headWorld = new THREE.Vector3();
    const bodyCenter = new THREE.Vector3();
    const view = { panX: 0, panZ: 0, zoom: 2.2, span: 1 };

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf4f6f8);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd5dde6, 1.15));
    const key = new THREE.DirectionalLight(0xffffff, 1.35);
    key.position.set(1.5, 4, 2);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xe7eef8, 0.45);
    fill.position.set(-2.5, 2.2, -1.5);
    scene.add(fill);

    const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    mount.appendChild(renderer.domElement);

    const resize = () => {
      const width = mount.clientWidth || 1;
      const height = mount.clientHeight || 1;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(mount);

    const placeCamera = () => {
      const target = bodyCenter.clone();
      target.x += view.panX;
      target.z += view.panZ;
      const position = headWorld.clone();
      position.y += view.zoom * 0.85;
      position.addScaledVector(screenUp, view.zoom * 0.55);
      position.x += view.panX;
      position.z += view.panZ;
      camera.position.copy(position);
      camera.up.copy(screenUp);
      camera.lookAt(target);
    };

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const onPointerDown = (event: PointerEvent) => {
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      renderer.domElement.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      const scale = view.span * 0.0022;
      view.panX -= dx * scale;
      view.panZ -= dy * scale;
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      view.zoom = THREE.MathUtils.clamp(
        view.zoom * Math.exp(event.deltaY * 0.001),
        view.span * 0.35,
        view.span * 3.2,
      );
    };
    const onDoubleClick = () => {
      resetViewRef.current = true;
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerUp);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });
    renderer.domElement.addEventListener("dblclick", onDoubleClick);

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        updateStatus("This browser has no camera API. The body stays in its rest pose.");
        return;
      }
      try {
        stream?.getTracks().forEach((track) => track.stop());
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (disposed) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();
        setCameraOn(true);
        updateStatus(landmarker ? "Looking for a face…" : "Camera on. Face tracker is still loading.");
      } catch (error) {
        const name = error instanceof DOMException ? error.name : "";
        if (name === "NotAllowedError" || name === "SecurityError") {
          updateStatus("Camera permission was blocked. Allow the camera for this site, then try again. The body stays in its rest pose.");
        } else if (name === "NotFoundError") {
          updateStatus("No camera was found. The body stays in its rest pose.");
        } else {
          updateStatus("The camera could not start. The body stays in its rest pose.");
        }
      }
    };
    startCameraRef.current = startCamera;
    let statusText = "";
    const updateStatus = (next: string) => {
      if (next === statusText) return;
      statusText = next;
      setStatus(next);
    };
    let poseStamp = 0;

    const publishPose = (next: HeadPose) => {
      const now = performance.now();
      if (now - poseStamp < 100) return;
      poseStamp = now;
      setPose((previous) => {
        if (
          Math.abs(previous.yaw - next.yaw) < 0.01 &&
          Math.abs(previous.pitch - next.pitch) < 0.01 &&
          Math.abs(previous.roll - next.roll) < 0.01
        ) {
          return previous;
        }
        return { yaw: next.yaw, pitch: next.pitch, roll: next.roll };
      });
    };

    const tick = () => {
      if (disposed) return;
      frame = requestAnimationFrame(tick);
      if (resetViewRef.current) {
        view.panX = 0;
        view.panZ = 0;
        view.zoom = view.span * 1.15;
        resetViewRef.current = false;
      }
      if (head) {
        let target = ZERO_POSE;
        const ready = video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && landmarker && stream;
        if (ready && landmarker) {
          try {
            const result = landmarker.detectForVideo(video, performance.now());
            const matrix = result.facialTransformationMatrixes?.[0];
            const quaternion = matrix ? quaternionFromFacialMatrix(matrix.data) : null;
            if (quaternion) {
              if (!neutral || resetNeutralRef.current) {
                neutral = quaternion.clone();
                resetNeutralRef.current = false;
              }
              target = poseFromMatrixDelta(neutral, quaternion, true);
              updateStatus("Tracking the face.");
            } else if (result.faceLandmarks[0]) {
              target = poseFromLandmarks(result.faceLandmarks[0], true) ?? ZERO_POSE;
              updateStatus("Tracking the face from landmarks.");
            } else {
              updateStatus("No face in frame. Hold still in front of the camera.");
            }
          } catch {
            updateStatus("Face tracking hit an error. The head eases back to rest.");
          }
        }
        const next = lerpPose(smoothed, target, 0.35);
        smoothed.yaw = next.yaw;
        smoothed.pitch = next.pitch;
        smoothed.roll = next.roll;
        applyHeadPose(head, restLocal, deltaFromEuler(next.yaw, next.pitch, next.roll));
        publishPose(next);
        head.getWorldPosition(headWorld);
      }
      placeCamera();
      renderer.render(scene, camera);
    };

    loadBody()
      .then((body) => {
        if (disposed) return;
        scene.add(body.root);
        head = body.head;
        restLocal = body.head.quaternion.clone();
        const box = new THREE.Box3().setFromObject(body.root);
        const size = box.getSize(new THREE.Vector3());
        view.span = Math.max(size.x, size.y, size.z, 0.5);
        view.zoom = view.span * 1.35;
        body.head.getWorldPosition(headWorld);
        box.getCenter(bodyCenter);
        screenUp.copy(headWorld).sub(bodyCenter);
        screenUp.y = 0;
        if (screenUp.lengthSq() < 1e-4) screenUp.set(0, 0, -1);
        screenUp.normalize();
        const ground = new THREE.Mesh(
          new THREE.CircleGeometry(Math.max(size.x, size.z, 0.4) * 0.85, 48),
          new THREE.MeshStandardMaterial({ color: 0xe6ebf0, roughness: 1, metalness: 0 }),
        );
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = box.min.y - 0.01;
        ground.position.x = (box.min.x + box.max.x) / 2;
        ground.position.z = (box.min.z + box.max.z) / 2;
        scene.add(ground);
        setSource(body.source);
        setHeadName(body.headName);
        updateStatus("Start the camera to drive the head bone. Drag to pan, scroll to zoom.");
      })
      .catch(() => {
        if (!disposed) updateStatus("The body rig failed to load.");
      });

    createFaceLandmarker()
      .then((created) => {
        if (disposed) {
          created.close();
          return;
        }
        landmarker = created;
        setTrackerReady(true);
      })
      .catch(() => {
        if (!disposed) {
          updateStatus("Face Landmarker failed to load vision_wasm_internal. The body stays in its rest pose.");
        }
      });

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onPointerUp);
      renderer.domElement.removeEventListener("wheel", onWheel);
      renderer.domElement.removeEventListener("dblclick", onDoubleClick);
      stream?.getTracks().forEach((track) => track.stop());
      landmarker?.close();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material?.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <section id="body" className="pt-4">
      <div className="mb-8 max-w-3xl">
        <h1 className="text-4xl md:text-5xl font-display mb-3 text-text-primary">Body viewer</h1>
        <p className="text-lg text-text-secondary leading-relaxed">
          Overhead view of a rigged body. The camera stays above the head.
          MediaPipe Face Landmarker, running on <span className="font-medium text-text-primary">vision_wasm_internal</span>,
          turns the head bone to follow your face.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
        <div
          ref={mountRef}
          className="relative h-[70vh] min-h-[420px] rounded-xl border border-border overflow-hidden bg-[#f4f6f8] touch-none"
        >
          <p className="pointer-events-none absolute left-4 top-4 text-xs font-medium text-text-secondary bg-surface/90 border border-border rounded-full px-3 py-1">
            Overhead · scroll to zoom · drag to pan
          </p>
        </div>

        <aside className="material-card flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-display mb-1">Face tracking</h2>
            <p className="text-sm text-text-secondary leading-relaxed">{status}</p>
          </div>

          <video
            ref={videoRef}
            className="w-full aspect-video rounded-lg bg-black object-cover -scale-x-100"
            playsInline
            muted
          />

          <button
            type="button"
            className="bg-primary text-white px-5 py-2.5 rounded-full text-sm font-medium hover:bg-primary-dark transition-colors inline-flex items-center justify-center gap-2"
            onClick={() => startCameraRef.current()}
          >
            <Video className="w-4 h-4" />
            {cameraOn ? "Restart camera" : "Start camera"}
          </button>

          <button
            type="button"
            className="border border-border text-text-secondary px-5 py-2 rounded-full text-sm font-medium hover:text-primary hover:border-primary transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-40"
            disabled={!cameraOn}
            onClick={() => {
              resetNeutralRef.current = true;
            }}
          >
            <RotateCcw className="w-4 h-4" />
            Set current face as neutral
          </button>

          <button
            type="button"
            className="text-sm font-medium text-text-secondary hover:text-primary"
            onClick={() => {
              resetViewRef.current = true;
            }}
          >
            Reset overhead view
          </button>

          <dl className="grid grid-cols-3 gap-2 text-center">
            {([
              ["Yaw", pose.yaw],
              ["Pitch", pose.pitch],
              ["Roll", pose.roll],
            ] as const).map(([label, value]) => (
              <div key={label} className="rounded-lg border border-border bg-background px-2 py-2">
                <dt className="text-[11px] uppercase tracking-wide text-text-secondary">{label}</dt>
                <dd className="text-sm font-medium text-text-primary">{formatDegrees(value)}</dd>
              </div>
            ))}
          </dl>

          <div className="text-xs text-text-secondary leading-relaxed space-y-2">
            <p>
              Head bone: <span className="font-medium text-text-primary">{headName || "…"}</span>
            </p>
            <p>{source ? sourceLabel(source) : "Choosing a rig…"}</p>
            <p>
              Tracker: {trackerReady ? "vision_wasm_internal ready" : "loading vision_wasm_internal"}
            </p>
            <p>
              The browser will ask for camera permission. Nothing is uploaded.
              If you deny it, the rig stays in the bind pose and you can still pan and zoom.
            </p>
            <p>
              CesiumMan © 2017 Cesium,{" "}
              <a
                className="text-primary hover:underline"
                href="https://creativecommons.org/licenses/by/4.0/"
                target="_blank"
                rel="noopener noreferrer"
              >
                CC BY 4.0
              </a>
              , used when <span className="font-medium">public/models/body.glb</span> is absent.
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
