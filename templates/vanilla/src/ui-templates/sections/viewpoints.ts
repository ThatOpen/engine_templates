import * as BUI from "@thatopen/ui";
import * as OBC from "@thatopen/components";
import * as OBF from "@thatopen/components-front";
import { appIcons } from "../../globals";
import { createTable } from "./table";

export interface ViewpointsPanelState {
  components: OBC.Components;
  world?: OBC.World;
}

type ViewpointRow = { Name: string; guid: string };

export const viewpointsPanelTemplate: BUI.StatefullComponent<
  ViewpointsPanelState
> = (state) => {
  const { components, world } = state;
  const viewpoints = components.get(OBC.Viewpoints);
  const highlighter = components.get(OBF.Highlighter);
  const fragments = components.get(OBC.FragmentsManager);

  // One row per saved viewpoint: go to it, or delete it.
  const table = createTable<ViewpointRow>("No viewpoints yet. Save the current view with Add.");
  table.headersHidden = true;
  table.noIndentation = true;
  table.hiddenColumns = ["guid"];

  table.dataTransform = {
    Name: (name, row) => {
      const viewpoint = viewpoints.list.get(row.guid!);
      const onGo = () => viewpoint?.go();
      const onDelete = () => viewpoints.list.delete(row.guid!);
      return BUI.html`
        <div style="display: flex; align-items: center; gap: 0.25rem; width: 100%;">
          <bim-label style="flex: 1; cursor: pointer;" icon=${appIcons.CAMERA} @click=${onGo}>${name}</bim-label>
          <bim-button style="flex: 0;" icon=${appIcons.DELETE} @click=${onDelete}></bim-button>
        </div>
      `;
    },
  };

  const updateList = () => {
    table.data = [...viewpoints.list.values()].map((viewpoint) => ({
      data: { Name: viewpoint.title ?? viewpoint.guid, guid: viewpoint.guid },
    }));
  };

  viewpoints.list.onItemSet.add(updateList);
  viewpoints.list.onItemUpdated.add(updateList);
  viewpoints.list.onItemDeleted.add(updateList);
  updateList();

  // Saves the camera, the selection and the colours shown right now.
  const onCreate = async ({ target }: { target: BUI.Button }) => {
    target.loading = true;
    const viewpoint = viewpoints.create();
    viewpoint.title = `Viewpoint ${viewpoints.list.size}`;
    viewpoint.world = world ?? null;
    // No snapshot image: only the camera is stored.
    await viewpoint.updateCamera(false);

    const selection = highlighter.selection.select;
    if (!OBC.ModelIdMapUtils.isEmpty(selection)) {
      const guids = await fragments.modelIdMapToGuids(selection);
      viewpoint.selectionComponents.add(...guids);
    }

    for (const [style, definition] of highlighter.styles) {
      if (!definition) continue;
      const map = highlighter.selection[style];
      if (OBC.ModelIdMapUtils.isEmpty(map)) continue;
      const guids = await fragments.modelIdMapToGuids(map);
      viewpoint.componentColors.set(definition.color.getHexString(), guids);
    }

    updateList();
    target.loading = false;
  };

  return BUI.html`
    <bim-panel-section fixed icon=${appIcons.CAMERA} label="Viewpoints">
      <bim-button style="flex: 0;" label="Add" icon=${appIcons.ADD} @click=${onCreate}></bim-button>
      ${table}
    </bim-panel-section>
  `;
};
