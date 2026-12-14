# Fractal Machine development

Run commands under `electric-sheep/`. Use Node 22.18 or later. Run `npm ci` to install. Use `npm run dev`, `npm run lint`, `npm test`, `npm run build` and `npm run portable`.

- Read README.md for performance controls and INSTRUMENT.md for the math.
- React subscribes to discrete events in src/Studio.ts. Keep frame timing, audio and sensor data outside React render state.
- The WebGL 2 renderer and GLSL programs live in src/engine. Check both deck previews and the clean master after changing a render pass.
- Scene settings live in src/scenes.ts. Keep src/session.ts validation and tests in sync when changing saved data.
- Keep the portable build self-contained. Route new static assets through src/assets.ts and scripts/standalone.mjs.
