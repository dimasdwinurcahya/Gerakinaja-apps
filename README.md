# Gerakinaja

Browser-based 3D motion showcase editor that turns static design shots into animated product demos—right in your browser, with no external motion software required.

**Live App:** [gerakiinaja.figma.site](https://gerakiinaja.figma.site) · **Case Study:** [dimas.figma.site/projects/motion-showcase](https://dimas.figma.site/projects/motion-showcase)

---

## Key Features

- **68 Animated 3D Templates** across 10 categories (*3D & Perspective, Multiscene, Bento, Isometric, Orbit, Carousel & Flow, Grid, Spotlight & Focus, Reveal & Wipe, Stack & Scatter*) with hover-only preview optimization to keep idle browsing lightweight.
- **Batch Media Slot Filling:** Drag and drop static UI shots into template slots or load built-in sample media immediately.
- **Real-Time Canvas & Keyframe Controls:** Adjust corner radius, padding, background styling, layer visibility, and timeline keyframes with instant canvas playback.
- **6 Aspect Ratios:** Switch seamlessly between `16:9`, `4:3`, `1:1`, `4:5`, `3:4`, and `9:16`.
- **Local-First Persistence & Export:** Projects stay stored locally in the browser; export smooth **MP4 / WebM** videos up to **2K at 60fps** completely client-side.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite
- **Rendering & Export:** Client-side Canvas animation engine, keyframe interpolation, local MP4/WebM video export
- **Formatting:** Oxfmt

---

## Local Development

Requirements: Node.js 22 and pnpm 10.34.3 (pinned in `.mise.toml`).

```bash
git clone https://github.com/dimasdwinurcahya/Gerakinaja-apps.git
cd Gerakinaja-apps
pnpm install --frozen-lockfile
pnpm dev
```

Open the local Vite URL printed in your terminal.

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the local development server |
| `pnpm build` | Build production bundle into `dist/` |
| `pnpm preview` | Preview the production build locally |
| `pnpm format` | Format source files with Oxfmt |

---

## Project Structure

```text
src/
  components/   Editor panels, live canvas viewport, and timeline UI
  engine/       Animation playback, interpolation, and rendering engine
  state/        Editor state management
  persistence/  Local browser project and media asset storage
  export/       Client-side MP4 / WebM export pipeline
  templates/    68 animated 3D showcase template definitions
```

---

## License

MIT © [Dimas Dwi Nurcahya](https://dimas.figma.site)
