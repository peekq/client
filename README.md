# WaredLC — Landing Site

Marketing site for **WaredLC**, a utility client for Minecraft 1.21.4 and 1.16.5.

Built with:

- [Vite](https://vitejs.dev/)
- [Three.js](https://threejs.org/) — animated procedural Minecraft-block field in the hero.
- [Lenis](https://lenis.darkroom.engineering/) — smooth scrolling.
- [GSAP](https://gsap.com/) + ScrollTrigger — entrance, scroll-triggered, and counter animations.

## Local development

```bash
npm install
npm run dev
```

Open the printed `http://localhost:5173` URL.

## Production build

```bash
npm run build
npm run preview
```

The static output lives in `dist/`.

## Project structure

```
index.html              Main shell (nav, hero, sections, footer)
src/
  main.js               Entry — wires Lenis + GSAP + tabs + counters
  three-scene.js        Three.js floating procedural-block scene
  modules-data.js       Module list shown in the Modules tabs
  style.css             All styles (single file)
public/
  favicon.svg
```

## Disclaimer

This site is a product page for a personal utility client. WaredLC is **not affiliated with Mojang Studios or Microsoft**. Minecraft is a trademark of Mojang AB. Use the client only on servers and game modes that explicitly allow it.
