import * as THREE from "three";
import * as OBC from "@thatopen/components";
import * as OBF from "@thatopen/components-front";

export type AppWorld = OBC.SimpleWorld<
  OBC.SimpleScene,
  OBC.OrthoPerspectiveCamera,
  OBF.PostproductionRenderer
>;

// The app's purple, used for the selection outline, the hover and the tools.
export const ACCENT = new THREE.Color("#6528d7");

/**
 * Creates the 3D world the app draws in:
 *
 * - WebGPU renderer (three's WebGPU build, see vite.config.ts).
 * - Frames on demand: nothing is drawn while nothing changes.
 * - Lower resolution while the camera moves, full resolution once it stops.
 * - The Color Pen Shadows look, selection drawn as an outline, soft hover.
 */
export const createWorld = (
  components: OBC.Components,
  container: HTMLElement,
) => {
  const worlds = components.get(OBC.Worlds);
  const world = worlds.create<
    OBC.SimpleScene,
    OBC.OrthoPerspectiveCamera,
    OBF.PostproductionRenderer
  >();

  world.name = "Main";
  world.scene = new OBC.SimpleScene(components);
  world.scene.setup();
  // No scene background: the renderer clears to the CSS background of its
  // container (see `bim-viewport` in style.css).
  world.scene.three.background = null;

  // Renderer: WebGPU, with a reversed depth buffer, which keeps faces that
  // are a few millimetres apart from flickering against each other.
  world.renderer = new OBF.PostproductionRenderer(components, container, {
    mode: "webgpu",
    reversedDepthBuffer: true,
  });
  world.renderer.showLogo = false;

  // Camera. A near plane of 1 m keeps the depth precise across the whole
  // building; lower it if you need to get closer than that to the models.
  world.camera = new OBC.OrthoPerspectiveCamera(components);
  world.camera.threePersp.near = 1;
  world.camera.threePersp.updateProjectionMatrix();
  world.camera.controls.restThreshold = 0.05;

  // The grid is created after the renderer, so it uses its WebGPU material.
  const grid = components.get(OBC.Grids).create(world);
  grid.material.uniforms.uColor.value = new THREE.Color(0x494b50);
  grid.material.uniforms.uSize1.value = 2;
  grid.material.uniforms.uSize2.value = 8;

  world.dynamicAnchor = false;

  components.get(OBC.Raycasters).get(world);

  setupPostproduction(world, grid);
  setupSelection(components, world);
  setupFramesOnDemand(components, world);
  warnIfNoWebGPU(container);

  return world;
};

/** Requests one frame. With frames on demand, call it after any visual change. */
export const requestRender = (world: AppWorld) => {
  if (world.renderer) world.renderer.needsUpdate = true;
};

const setupPostproduction = (world: AppWorld, grid: OBC.SimpleGrid) => {
  const renderer = world.renderer!;
  const { postproduction } = renderer;
  postproduction.enabled = true;
  postproduction.style = OBF.PostproductionAspect.COLOR_PEN_SHADOWS;
  // The grid is drawn over the composition, not inked like the models.
  postproduction.basePass.isolatedMaterials.push(grid.material);

  // Draw while the camera moves at a lower resolution, and at full
  // resolution again once it has been still for `settleMs`. While moving
  // the resolution never drops below one pixel per CSS pixel, so on a
  // screen without display scaling (device pixel ratio 1) it stays the same.
  renderer.movingResolution.enabled = true;
  renderer.movingResolution.scale = 0.5;
  renderer.movingResolution.settleMs = 300;

  // The WebGL-only resolution scaler would fight with the two settings
  // above, so it stays off.
  renderer.adaptiveResolution = false;
};

/**
 * Selection is drawn as an outline instead of recolouring the models (much
 * cheaper on big models), and the item under the pointer gets a soft tint.
 */
const setupSelection = (components: OBC.Components, world: AppWorld) => {
  const highlighter = components.get(OBF.Highlighter);
  highlighter.setup({ world, selectMaterialDefinition: null });

  const outliner = components.get(OBF.Outliner);
  outliner.world = world;
  outliner.color = ACCENT;
  outliner.fillColor = ACCENT;
  outliner.fillOpacity = 0.4;
  outliner.enabled = true;
  highlighter.events.select.onHighlight.add((map) => outliner.addItems(map));
  highlighter.events.select.onClear.add((map) => outliner.removeItems(map));

  const hoverer = components.get(OBF.Hoverer);
  hoverer.world = world;
  hoverer.enabled = true;
  // No fade animation: with frames on demand its in-between frames would not
  // be drawn anyway.
  hoverer.fade = false;
  hoverer.material = new THREE.MeshBasicMaterial({
    color: 0xb79bf0,
    transparent: true,
    opacity: 0.3,
    depthTest: false,
  });
  // Drawn over the composition, like the grid.
  world.renderer!.postproduction.basePass.isolatedMaterials.push(
    hoverer.material,
  );
};

/**
 * Frames on demand: the renderer only draws when `needsUpdate` is set. These
 * are the moments something on screen can change.
 */
const setupFramesOnDemand = (components: OBC.Components, world: AppWorld) => {
  const renderer = world.renderer!;
  renderer.mode = OBC.RendererMode.MANUAL;
  // Keep the full look while navigating (WebGL would otherwise switch the
  // postproduction off while moving).
  renderer.turnOffOnManualMode = false;

  const ask = () => requestRender(world);
  const fragments = components.get(OBC.FragmentsManager);

  // The camera moves: draw, and let the models load the detail they need.
  world.camera.controls.addEventListener("update", () => {
    ask();
    if (fragments.initialized) fragments.core.update();
  });
  world.camera.projection.onChanged.add(ask);
  renderer.onResize.add(() => {
    world.camera.updateAspect();
    ask();
  });

  // The pointer moves, clicks or a key is pressed: hover, measurements,
  // section planes and toolbar actions all start this way. Picks are
  // answered a moment later, so a second frame follows the last event.
  let lastInput = 0;
  let trailing: ReturnType<typeof setTimeout> | undefined;
  const onInput = () => {
    lastInput = performance.now();
    ask();
    clearTimeout(trailing);
    trailing = setTimeout(ask, 100);
  };
  for (const type of ["pointermove", "pointerdown", "pointerup", "wheel"]) {
    renderer.container.addEventListener(type, onInput, { passive: true });
  }
  // Buttons and keys anywhere in the app (hide, isolate, ghost...).
  window.addEventListener("click", onInput);
  window.addEventListener("keydown", onInput);

  const hoverer = components.get(OBF.Hoverer);
  hoverer.onHoverStarted.add(ask);
  hoverer.onHoverEnded.add(ask);

  // The models draw their tiles in their own time. A frame when tiles come or
  // go, and after each update cycle for a short while after the last input
  // (hiding or colouring items changes the tiles in place). Cycles keep
  // ending at rest too, so outside that window they are ignored.
  fragments.list.onItemSet.add(({ value: model }) => {
    model.tiles.onItemSet.add(ask);
    model.tiles.onItemDeleted.add(ask);
    model.onViewUpdated.add(() => {
      if (performance.now() - lastInput < 2000) ask();
    });
    ask();
  });
  fragments.list.onItemDeleted.add(ask);
};

// The 3D view needs WebGPU. Without it, three falls back to WebGL 2, so the
// person is told which browsers give the full experience.
const warnIfNoWebGPU = (container: HTMLElement) => {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  const check = gpu
    ? gpu.requestAdapter().then((adapter) => !adapter, () => true)
    : Promise.resolve(true);
  check.then((noWebGPU) => {
    if (!noWebGPU) return;
    const message =
      "This browser has no WebGPU. Use an up-to-date desktop browser with hardware acceleration on.";
    console.warn(message);
    const label = document.createElement("bim-label");
    label.className = "viewer-message-label";
    label.textContent = message;
    label.style.cssText =
      "position: absolute; top: 1rem; left: 50%; transform: translateX(-50%); z-index: 200;";
    container.append(label);
  });
};
