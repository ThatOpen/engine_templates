import * as BUI from "@thatopen/ui";
import * as OBC from "@thatopen/components";
import * as OBF from "@thatopen/components-front";
import * as FRAGS from "@thatopen/fragments";
import { appIcons } from "../../globals";
import { createTable } from "./table";

export interface SpatialTreePanelState {
  components: OBC.Components;
}

type TreeRow = { Name: string; key: string };

// The loaded models' spatial structure: site, building, storeys and the
// elements in each, grouped by category. Clicking a row selects its items.
export const spatialTreePanelTemplate: BUI.StatefullComponent<
  SpatialTreePanelState
> = (state) => {
  const { components } = state;
  const fragments = components.get(OBC.FragmentsManager);
  const highlighter = components.get(OBF.Highlighter);

  const table = createTable<TreeRow>("Load a model to see its structure.");
  table.headersHidden = true;
  table.hiddenColumns = ["key"];
  table.preserveStructureOnFilter = true;

  // What each row selects, by row key.
  const rowItems = new Map<string, OBC.ModelIdMap>();

  table.dataTransform = {
    Name: (name, row) => {
      const onClick = async () => {
        const items = rowItems.get(row.key!);
        if (items) await highlighter.highlightByID("select", items, true, false);
      };
      return BUI.html`<bim-label style="cursor: pointer;" @click=${onClick}>${name}</bim-label>`;
    },
  };

  const modelTree = async (model: FRAGS.FragmentsModel) => {
    const structure = await model.getSpatialStructure();

    // The names of every item in the tree, asked for in one go.
    const localIds: number[] = [];
    const collect = (node: FRAGS.SpatialTreeItem) => {
      if (node.localId !== null) localIds.push(node.localId);
      node.children?.forEach(collect);
    };
    collect(structure);
    const data = await model.getItemsData(localIds, {
      attributesDefault: false,
      attributes: ["Name"],
    });
    const names = new Map<number, string>();
    localIds.forEach((localId, i) => {
      const attribute = data[i]?.Name;
      if (attribute && "value" in attribute && attribute.value) {
        names.set(localId, String(attribute.value));
      }
    });

    const toRow = (node: FRAGS.SpatialTreeItem): BUI.TableGroupData<TreeRow> => {
      const key = BUI.Manager.newRandomId();
      const children = node.children?.map(toRow);
      let name: string;
      if (node.localId !== null) {
        // A spatial element or an element: selects itself.
        name = names.get(node.localId) ?? node.category ?? String(node.localId);
        rowItems.set(key, { [model.modelId]: new Set([node.localId]) });
      } else {
        // A category group (all the walls of a storey...): selects its items.
        name = node.category ?? "Items";
        const ids = (node.children ?? [])
          .map((child) => child.localId)
          .filter((id): id is number => id !== null);
        rowItems.set(key, { [model.modelId]: new Set(ids) });
      }
      return { data: { Name: name, key }, children };
    };

    const root = toRow(structure);
    root.data.Name = model.modelId;
    return root;
  };

  const updateTree = async () => {
    rowItems.clear();
    const trees = [];
    for (const model of fragments.list.values()) {
      trees.push(await modelTree(model));
    }
    table.data = trees;
  };

  // Rebuilt when a model finishes loading or is removed.
  fragments.core.onModelLoaded.add(updateTree);
  fragments.list.onItemDeleted.add(updateTree);
  updateTree();

  const onSearch = (e: Event) => {
    table.queryString = (e.target as BUI.TextInput).value;
  };

  return BUI.html`
    <bim-panel-section fixed icon=${appIcons.TREE} label="Spatial Tree">
      <bim-text-input @input=${onSearch} vertical placeholder="Search..." debounce="200"></bim-text-input>
      ${table}
    </bim-panel-section>
  `;
};
