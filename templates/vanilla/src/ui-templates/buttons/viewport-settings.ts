import * as BUI from "@thatopen/ui";
import * as OBC from "@thatopen/components";
import * as OBF from "@thatopen/components-front";
import { appIcons } from "../../globals";

interface ViewportSettingsState {
  components: OBC.Components;
  world: OBC.SimpleWorld<
    OBC.SimpleScene,
    OBC.OrthoPerspectiveCamera,
    OBF.PostproductionRenderer
  >;
}

// IfcSpace volumes wrap whole rooms, so while visible they win most picks
// over the elements inside them. They start hidden, like in most viewers.
export const spacesSettings = { visible: false };

export const setSpacesVisibility = async (
  components: OBC.Components,
  visible: boolean,
  modelIds?: string[],
) => {
  const fragments = components.get(OBC.FragmentsManager);
  const modelIdMap: OBC.ModelIdMap = {};
  for (const [modelId, model] of fragments.list) {
    if (modelIds && !modelIds.includes(modelId)) continue;
    const categories = await model.getItemsOfCategories([/^IFCSPACE$/]);
    const localIds = Object.values(categories).flat();
    if (localIds.length > 0) modelIdMap[modelId] = new Set(localIds);
  }
  if (Object.keys(modelIdMap).length === 0) return;
  await components.get(OBC.Hider).set(visible, modelIdMap);
};

export const viewportSettingsTemplate: BUI.StatefullComponent<
  ViewportSettingsState
> = (state) => {
  const { components, world } = state;

  const grids = components.get(OBC.Grids);

  const worldGrid = grids.list.get(world.uuid);
  let worldEnableCheckbox: BUI.TemplateResult | undefined;
  if (worldGrid) {
    const onToggleGrid = ({ target }: { target: BUI.Checkbox }) => {
      worldGrid.visible = target.checked;
      target.checked = worldGrid.visible;
    };

    worldEnableCheckbox = BUI.html`
      <bim-checkbox style="width: 15rem;" ?checked=${worldGrid.visible} label="Grid" @change=${onToggleGrid}></bim-checkbox>
    `;
  }

  const onToggleSpaces = async ({ target }: { target: BUI.Checkbox }) => {
    spacesSettings.visible = target.checked;
    await setSpacesVisibility(components, target.checked);
  };

  const onProjectionChange = ({ target }: { target: BUI.Dropdown }) => {
    const [projection] = target.value as OBC.CameraProjection[];
    if (!projection) return;
    world.camera.projection.set(projection);
    world.renderer?.postproduction.updateCamera();
  };

  return BUI.html`
    <bim-button style="position: absolute; top: 0.5rem; right: 0.5rem; background-color: transparent;" icon=${appIcons.SETTINGS}>
      <bim-context-menu style="width: 15rem; gap: 0.25rem">
        ${worldEnableCheckbox}
        <bim-checkbox label="Show spaces" ?checked=${spacesSettings.visible} @change=${onToggleSpaces}></bim-checkbox>
        <bim-dropdown label="Camera Projection" @change=${onProjectionChange}>
          <bim-option label="Perspective" ?checked=${world.camera.projection.current === "Perspective"}></bim-option> 
          <bim-option label="Orthographic" ?checked=${world.camera.projection.current === "Orthographic"}></bim-option> 
        </bim-dropdown>
      </bim-context-menu> 
    </bim-button>
  `;
};
