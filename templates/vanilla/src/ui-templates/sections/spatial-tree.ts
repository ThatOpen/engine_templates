import * as BUI from "@thatopen/ui";
import * as CUI from "@thatopen/ui-obc";
import * as OBC from "@thatopen/components";
import { appIcons } from "../../globals";

export interface SpatialTreePanelState {
  components: OBC.Components;
}

// The loaded models' spatial structure (site, building, storeys and the
// elements in each). It follows the models list by itself.
export const spatialTreePanelTemplate: BUI.StatefullComponent<
  SpatialTreePanelState
> = (state) => {
  const { components } = state;
  const fragments = components.get(OBC.FragmentsManager);

  const [tree] = CUI.tables.spatialTree({
    components,
    models: [...fragments.list.values()],
  });

  tree.preserveStructureOnFilter = true;

  const onSearch = (e: Event) => {
    const input = e.target as BUI.TextInput;
    tree.queryString = input.value;
  };

  return BUI.html`
    <bim-panel-section fixed icon=${appIcons.TREE} label="Spatial Tree">
      <bim-text-input @input=${onSearch} vertical placeholder="Search..." debounce="200"></bim-text-input>
      ${tree}
    </bim-panel-section>
  `;
};
