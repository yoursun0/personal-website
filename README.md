# Helic Leung — Personal Website

Single-page portfolio for [Helic Leung](https://yoursun0.github.io/personal-website/) (Leung Ming Lam), an IT manager and technical lead in Hong Kong. The page presents his profile, skills, work history, education, certifications, and publications. A [3D body viewer](#3d-body-viewer) maps a webcam face onto a rigged skeleton.

![Homepage of Helic Leung's personal website](docs/homepage.png)

## Tech stack

- React 19 and TypeScript
- Vite 6
- Tailwind CSS 4
- Motion for section animation
- Lucide for icons
- Three.js for the body viewer
- MediaPipe Tasks Vision (`vision_wasm_internal`) for face tracking

Profile copy lives in `src/data.ts`. `src/types.ts` describes that data, and `src/App.tsx` renders the sections: About, Skills, Experience, Education, Certifications, and Publications.

## Run locally

**Prerequisites:** Node.js 18 or newer.

1. Install dependencies:
   `npm install`
2. Start the dev server:
   `npm run dev`
3. Open [http://localhost:3000/personal-website/](http://localhost:3000/personal-website/)

The dev server listens on port 3000. `vite.config.ts` sets `base` to `/personal-website/`, so the app is served under that path.

No environment variables are required for the portfolio or the body viewer.

Other scripts:

- `npm run build` — production build into `dist/`
- `npm run preview` — serve the production build locally
- `npm run lint` — typecheck with `tsc --noEmit`
- `npm test` — bone selection and face-pose checks
- `npm run deploy` — build, then publish `dist/` to the `gh-pages` branch

## Project structure

```
index.html                         HTML shell
src/main.tsx                       React entry
src/App.tsx                        Layout, sections, and the #body route
src/body/                          Overhead viewer, bone pose, face tracking
src/data.ts                        CV content
src/types.ts                       Types for the CV content
src/index.css                      Tailwind theme and shared styles
public/models/cesium-man.glb       Bundled rig used when body.glb is absent
public/mediapipe/                  Face Landmarker model and vision_wasm_internal
vite.config.ts                     Vite, React, and Tailwind configuration
```

## 3D body viewer

Open [http://localhost:3000/personal-website/#body](http://localhost:3000/personal-website/#body), or use **Body** in the nav.

The camera sits above the head and looks down the body. Scroll zooms, drag pans, and a double-click or **Reset overhead view** returns to the starting frame. The camera does not orbit, so the overhead orientation stays fixed relative to the rig.

**Camera permission.** Click **Start camera**. The browser asks for the webcam. Frames stay on this machine; nothing is uploaded. If you block the camera, no camera is attached, or Face Landmarker fails to load, the rig stays in its bind pose and pan/zoom still work. **Set current face as neutral** treats the pose in frame as zero rotation.

Face Landmarker runs in video mode through `FilesetResolver.forVisionTasks(..., false)`, which loads `public/mediapipe/wasm/vision_wasm_internal.js` and `vision_wasm_internal.wasm`. The model file is `public/mediapipe/face_landmarker.task` (MediaPipe face landmarker, float16). Those files are vendored so the page does not depend on a CDN at runtime.

**Rig.** The page loads `public/models/body.glb` when that file exists. This repository did not contain a rigged GLB or any bone utilities, so the stand-in is CesiumMan (`public/models/cesium-man.glb`, © 2017 Cesium, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). See `public/models/ATTRIBUTION.md`.

Head motion is a world-space rotation on top of the bind quaternion. Joint translation is left alone so the skin stays attached. The joint is chosen by name: `Head` or `mixamorig:Head` first, otherwise the distal neck (`neck_joint_2`). CesiumMan uses `Skeleton_neck_joint_2`. To use your own rig, add `public/models/body.glb` and reload.

## Deploy

GitHub Pages for this repository serves the `gh-pages` branch at [https://yoursun0.github.io/personal-website/](https://yoursun0.github.io/personal-website/). `npm run deploy` is the script that publishes `dist/` there.

Pushes to `main` also run [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which builds the app and publishes the `./build` directory to the `yoursun0/yoursun0.github.io` repository.
