/* eslint-disable import/no-extraneous-dependencies */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { defineConfig } from "vite";

// web-ifc's JS and its .wasm must be the same version. Read the version of
// the web-ifc actually installed, so the wasm URL in main.ts follows it.
const webIfcDir = dirname(createRequire(import.meta.url).resolve("web-ifc"));
const webIfcVersion: string = JSON.parse(
  readFileSync(join(webIfcDir, "package.json"), "utf8"),
).version;

export default defineConfig({
  base: "./",
  define: {
    __WEB_IFC_VERSION__: JSON.stringify(webIfcVersion),
  },
  resolve: {
    // The viewer draws with WebGPU (see src/world.ts). For that, every import
    // of "three" must get three's WebGPU build, and the two WebGL-only addons
    // the libraries import (fat lines and the postprocessing passes) go to the
    // stand-ins that @thatopen/components-front ships for this purpose.
    alias: [
      { find: /^three$/, replacement: "three/webgpu" },
      {
        find: /^three\/(examples\/jsm|addons)\/lines\/(Line2|LineSegments2|LineMaterial|Wireframe)\.js$/,
        replacement: "@thatopen/components-front/webgpu/lines.mjs",
      },
      {
        find: /^three\/(examples\/jsm|addons)\/postprocessing\/.*$/,
        replacement: "@thatopen/components-front/webgpu/webgl-addons-stub.mjs",
      },
    ],
  },
  esbuild: {
    supported: {
      "top-level-await": true,
    },
  },
});
