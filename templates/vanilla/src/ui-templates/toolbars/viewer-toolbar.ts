import * as BUI from "@thatopen/ui";
import * as OBC from "@thatopen/components";
import * as OBF from "@thatopen/components-front";
import * as FRAGS from "@thatopen/fragments";
import * as THREE from "three";
import { appIcons, tooltips } from "../../globals";

export interface ViewerToolbarState {
  components: OBC.Components;
  world: OBC.World;
}

const originalColors = new Map<
  FRAGS.BIMMaterial,
  { color: number; transparent: boolean; opacity: number }
>();

const setModelTransparent = (components: OBC.Components) => {
  const fragments = components.get(OBC.FragmentsManager);

  const materials = [...fragments.core.models.materials.list.values()];
  for (const material of materials) {
    if (material.userData.customId) continue;
    // save colors
    let color: number | undefined;
    let opacity: number | undefined;
    if ("color" in material) {
      color = material.color.getHex();
      opacity = material.opacity;
    } else {
      color = material.lodColor.getHex();
      opacity = material.lodOpacity;
    }

    originalColors.set(material, {
      color,
      transparent: material.transparent,
      opacity,
    });

    // set color
    material.transparent = true;
    material.needsUpdate = true;
    if ("color" in material) {
      material.color.setColorName("white");
      material.opacity = 0.05;
    } else {
      material.lodColor.setColorName("white");
      material.lodOpacity = 0.05;
    }
  }
};

const restoreModelMaterials = () => {
  for (const [material, data] of originalColors) {
    const { color, transparent, opacity } = data;
    material.transparent = transparent;
    if ("color" in material) {
      material.color.setHex(color);
      material.opacity = opacity;
    } else {
      material.lodColor.setHex(color);
      material.lodOpacity = opacity;
    }
    material.needsUpdate = true;
  }
  originalColors.clear();
};

export const viewerToolbarTemplate: BUI.StatefullComponent<
  ViewerToolbarState
> = (state) => {
  const { components, world } = state;

  const highlighter = components.get(OBF.Highlighter);
  const hider = components.get(OBC.Hider);

  const onToggleGhost = () => {
    if (originalColors.size) {
      restoreModelMaterials();
    } else {
      setModelTransparent(components);
    }
  };

  let focusBtn: BUI.TemplateResult | undefined;
  if (world.camera instanceof OBC.SimpleCamera) {
    const onFocus = async ({ target }: { target: BUI.Button }) => {
      if (!(world.camera instanceof OBC.SimpleCamera)) return;
      const selection = highlighter.selection.select;
      target.loading = true;
      await world.camera.fitToItems(
        OBC.ModelIdMapUtils.isEmpty(selection) ? undefined : selection,
      );
      target.loading = false;
    };

    focusBtn = BUI.html`<bim-button icon=${appIcons.FOCUS} label="Focus" @click=${onFocus}><bim-tooltip><bim-label style="font-weight: bold;">${tooltips.FOCUS.TITLE}</bim-label><bim-label style="white-space: normal; width: 14rem;">${tooltips.FOCUS.TEXT}</bim-label></bim-tooltip></bim-button>`;
  }

  const onHide = async ({ target }: { target: BUI.Button }) => {
    const selection = highlighter.selection.select;
    if (OBC.ModelIdMapUtils.isEmpty(selection)) return;
    target.loading = true;
    await hider.set(false, selection);
    target.loading = false;
  };

  const onIsolate = async ({ target }: { target: BUI.Button }) => {
    const selection = highlighter.selection.select;
    if (OBC.ModelIdMapUtils.isEmpty(selection)) return;
    target.loading = true;
    await hider.isolate(selection);
    target.loading = false;
  };

  const onShowAll = async ({ target }: { target: BUI.Button }) => {
    target.loading = true;
    await hider.set(true);
    target.loading = false;
  };

  const colorInputId = BUI.Manager.newRandomId();
  const getColorValue = () => {
    const input = document.getElementById(
      colorInputId,
    ) as BUI.ColorInput | null;
    if (!input) return null;
    return input.color;
  };

  const onApplyColor = async ({ target }: { target: BUI.Button }) => {
    const colorValue = getColorValue();
    const selection = highlighter.selection.select;
    if (OBC.ModelIdMapUtils.isEmpty(selection) || !colorValue) return;
    const color = new THREE.Color(colorValue);
    const style = [...highlighter.styles.entries()].find(([, definition]) => {
      if (!definition) return false;
      return definition.color.getHex() === color.getHex();
    });
    target.loading = true;
    if (style) {
      const name = style[0];
      if (name === "select") {
        target.loading = false;
        return;
      }
      await highlighter.highlightByID(name, selection, false, false);
    } else {
      highlighter.styles.set(colorValue, {
        color,
        renderedFaces: FRAGS.RenderedFaces.ONE,
        opacity: 1,
        transparent: false,
      });
      await highlighter.highlightByID(colorValue, selection, false, false);
    }
    await highlighter.clear("select");
    target.loading = false;
  };

  return BUI.html`
    <bim-toolbar>
      <bim-toolbar-section label="Visibility" icon=${appIcons.SHOW}>
        <bim-button icon=${appIcons.SHOW} label="Show All" @click=${onShowAll}><bim-tooltip><bim-label style="font-weight: bold;">${tooltips.SHOW_ALL.TITLE}</bim-label><bim-label style="white-space: normal; width: 14rem;">${tooltips.SHOW_ALL.TEXT}</bim-label></bim-tooltip></bim-button> 
        <bim-button icon=${appIcons.TRANSPARENT} label="Toggle Ghost" @click=${onToggleGhost}><bim-tooltip><bim-label style="font-weight: bold;">${tooltips.GHOST.TITLE}</bim-label><bim-label style="white-space: normal; width: 14rem;">${tooltips.GHOST.TEXT}</bim-label></bim-tooltip></bim-button>
      </bim-toolbar-section> 
      <bim-toolbar-section label="Selection" icon=${appIcons.SELECT}>
        ${focusBtn}
        <bim-button icon=${appIcons.HIDE} label="Hide" @click=${onHide}><bim-tooltip><bim-label style="font-weight: bold;">${tooltips.HIDE.TITLE}</bim-label><bim-label style="white-space: normal; width: 14rem;">${tooltips.HIDE.TEXT}</bim-label></bim-tooltip></bim-button> 
        <bim-button icon=${appIcons.ISOLATE} label="Isolate" @click=${onIsolate}><bim-tooltip><bim-label style="font-weight: bold;">${tooltips.ISOLATE.TITLE}</bim-label><bim-label style="white-space: normal; width: 14rem;">${tooltips.ISOLATE.TEXT}</bim-label></bim-tooltip></bim-button>
        <bim-button icon=${appIcons.COLORIZE} label="Colorize">
          <bim-context-menu>
            <div style="display: flex; gap: 0.5rem; width: 10rem;">
              <bim-color-input id=${colorInputId}></bim-color-input>
              <bim-button label="Apply" @click=${onApplyColor}></bim-button>
            </div>
          </bim-context-menu>
        </bim-button>
      </bim-toolbar-section> 
    </bim-toolbar>
  `;
};
