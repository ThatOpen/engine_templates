import * as BUI from "@thatopen/ui";
import * as OBC from "@thatopen/components";
import { appIcons } from "../../globals";
import { createTable } from "./table";
import { setSpacesVisibility, spacesSettings } from "../buttons/viewport-settings";

export interface ModelsPanelState {
  components: OBC.Components;
}

type ModelRow = { Name: string; modelId: string };

// Opens a file picker and gives back the chosen file, or null if cancelled.
const pickFile = (accept: string) =>
  new Promise<File | null>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.addEventListener("change", () => resolve(input.files?.[0] ?? null));
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });

export const modelsPanelTemplate: BUI.StatefullComponent<ModelsPanelState> = (
  state,
) => {
  const { components } = state;
  const ifcLoader = components.get(OBC.IfcLoader);
  const fragments = components.get(OBC.FragmentsManager);
  const hider = components.get(OBC.Hider);

  // One row per loaded model, with buttons to hide it and to remove it.
  const table = createTable<ModelRow>("No models loaded yet. Add one with +.");
  table.headersHidden = true;
  table.noIndentation = true;
  table.hiddenColumns = ["modelId"];

  const hiddenModels = new Set<string>();

  const updateList = () => {
    table.data = [...fragments.list.keys()].map((modelId) => ({
      data: { Name: modelId, modelId },
    }));
  };

  const toggleModel = async (modelId: string) => {
    const model = fragments.list.get(modelId);
    if (!model) return;
    const show = hiddenModels.has(modelId);
    if (show) hiddenModels.delete(modelId);
    else hiddenModels.add(modelId);
    const items = await model.getItemsIdsWithGeometry();
    await hider.set(show, { [modelId]: new Set(items) });
    // Showing a model shows its spaces too: hide them again if they should be.
    if (show && !spacesSettings.visible) {
      await setSpacesVisibility(components, false, [modelId]);
    }
    updateList();
  };

  const removeModel = (modelId: string) => {
    hiddenModels.delete(modelId);
    fragments.core.disposeModel(modelId);
  };

  table.dataTransform = {
    Name: (name, row) => {
      const modelId = row.modelId!;
      const hidden = hiddenModels.has(modelId);
      const onToggle = async ({ target }: { target: BUI.Button }) => {
        target.loading = true;
        await toggleModel(modelId);
        target.loading = false;
      };
      return BUI.html`
        <div style="display: flex; align-items: center; gap: 0.25rem; width: 100%;">
          <bim-label style="flex: 1;" icon=${appIcons.MODEL}>${name}</bim-label>
          <bim-button style="flex: 0;" icon=${hidden ? appIcons.HIDE : appIcons.SHOW} @click=${onToggle}></bim-button>
          <bim-button style="flex: 0;" icon=${appIcons.DELETE} @click=${() => removeModel(modelId)}></bim-button>
        </div>
      `;
    },
  };

  fragments.list.onItemSet.add(updateList);
  fragments.list.onItemDeleted.add(updateList);
  updateList();

  const loadFile = async (
    target: BUI.Button,
    accept: string,
    load: (bytes: Uint8Array, name: string) => Promise<unknown>,
  ) => {
    const file = await pickFile(accept);
    if (!file) return;
    target.loading = true;
    const bytes = new Uint8Array(await file.arrayBuffer());
    await load(bytes, file.name.replace(/\.(ifc|frag)$/i, ""));
    target.loading = false;
    BUI.ContextMenu.removeMenus();
  };

  const onAddIfc = ({ target }: { target: BUI.Button }) =>
    loadFile(target, ".ifc", (bytes, name) => ifcLoader.load(bytes, true, name));

  const onAddFragments = ({ target }: { target: BUI.Button }) =>
    loadFile(target, ".frag", (bytes, name) =>
      fragments.core.load(bytes, { modelId: name }),
    );

  const onSearch = (e: Event) => {
    table.queryString = (e.target as BUI.TextInput).value;
  };

  return BUI.html`
    <bim-panel-section fixed icon=${appIcons.MODEL} label="Models">
      <div style="display: flex; gap: 0.5rem;">
        <bim-text-input @input=${onSearch} vertical placeholder="Search..." debounce="200"></bim-text-input>
        <bim-button style="flex: 0;" icon=${appIcons.ADD}>
          <bim-context-menu style="gap: 0.25rem;">
            <bim-button label="IFC" @click=${onAddIfc}></bim-button>
            <bim-button label="Fragments" @click=${onAddFragments}></bim-button>
          </bim-context-menu>
        </bim-button>
      </div>
      ${table}
    </bim-panel-section>
  `;
};
