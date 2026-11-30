# Helic Leung — Personal Website

Single-page portfolio for [Helic Leung](https://yoursun0.github.io/personal-website/) (Leung Ming Lam), an IT manager and technical lead in Hong Kong. The page presents his profile, skills, work history, education, certifications, and publications.

![Homepage of Helic Leung's personal website](docs/homepage.png)

## Tech stack

- React 19 and TypeScript
- Vite 6
- Tailwind CSS 4
- Motion for section animation
- Lucide for icons

Profile copy lives in `src/data.ts`. `src/types.ts` describes that data, and `src/App.tsx` renders the sections: About, Skills, Experience, Education, Certifications, and Publications.

## Run locally

**Prerequisites:** Node.js 18 or newer.

1. Install dependencies:
   `npm install`
2. Start the dev server:
   `npm run dev`
3. Open [http://localhost:3000/personal-website/](http://localhost:3000/personal-website/)

The dev server listens on port 3000. `vite.config.ts` sets `base` to `/personal-website/`, so the app is served under that path.

Other scripts:

- `npm run build` — production build into `dist/`
- `npm run preview` — serve the production build locally
- `npm run lint` — typecheck with `tsc --noEmit`
- `npm run deploy` — build, then publish `dist/` to the `gh-pages` branch

## Project structure

```
index.html        HTML shell
src/main.tsx      React entry
src/App.tsx       Layout and sections
src/data.ts       CV content
src/types.ts      Types for the CV content
src/index.css     Tailwind theme and shared styles
vite.config.ts    Vite, React, and Tailwind configuration
```

## Deploy

GitHub Pages for this repository serves the `gh-pages` branch at [https://yoursun0.github.io/personal-website/](https://yoursun0.github.io/personal-website/). `npm run deploy` is the script that publishes `dist/` there.

Pushes to `main` also run [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which builds the app and publishes the `./build` directory to the `yoursun0/yoursun0.github.io` repository.
