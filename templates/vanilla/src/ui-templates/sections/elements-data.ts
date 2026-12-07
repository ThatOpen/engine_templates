import * as BUI from "@thatopen/ui";
import * as OBC from "@thatopen/components";
import * as OBF from "@thatopen/components-front";
import * as FRAGS from "@thatopen/fragments";
import { appIcons } from "../../globals";
import { createTable } from "./table";

export interface ElementsDataPanelState {
  components: OBC.Components;
}

type DataRow = { Name: string; Value: string };

// What is read of each selected item: its attributes and its property sets
// (IsDefinedBy holds the property and quantity sets, with their values).
const itemsDataConfig: Partial<FRAGS.ItemsDataConfig> = {
  attributesDefault: true,
  relationsDefault: { attributes: false, relations: false },
  relations: { IsDefinedBy: { attributes: true, relations: true } },
};

const attributeNames: Record<string, string> = {
  _category: "Category",
  _localId: "Local ID",
  _guid: "GUID",
};

const valueOf = (attribute: FRAGS.ItemData[string] | undefined) => {
  if (!attribute || Array.isArray(attribute)) return "";
  const { value } = attribute;
  return typeof value === "number" ? String(Math.round(value * 1000) / 1000) : String(value ?? "");
};

// One property of a set: its name and the first of its "...Value" attributes
// (NominalValue for properties, LengthValue, AreaValue... for quantities).
const propertyRow = (property: FRAGS.ItemData): BUI.TableGroupData<DataRow> => {
  const valueKey = Object.keys(property).find((key) => key.endsWith("Value"));
  return {
    data: {
      Name: valueOf(property.Name),
      Value: valueKey ? valueOf(property[valueKey]) : "",
    },
  };
};

// The rows of one item: a group with its attributes and one per property set.
const itemRows = (item: FRAGS.ItemData): BUI.TableGroupData<DataRow> => {
  const attributes: BUI.TableGroupData<DataRow>[] = [];
  for (const [key, attribute] of Object.entries(item)) {
    if (Array.isArray(attribute)) continue;
    attributes.push({ data: { Name: attributeNames[key] ?? key, Value: valueOf(attribute) } });
  }

  const sets: BUI.TableGroupData<DataRow>[] = [];
  const definitions = item.IsDefinedBy;
  if (Array.isArray(definitions)) {
    for (const set of definitions) {
      const properties = set.HasProperties ?? set.Quantities;
      if (!Array.isArray(properties)) continue;
      sets.push({
        data: { Name: valueOf(set.Name), Value: "" },
        children: properties.map(propertyRow),
      });
    }
  }

  const name = valueOf(item.Name) || valueOf(item._category);
  return {
    data: { Name: name, Value: "" },
    children: [{ data: { Name: "Attributes", Value: "" }, children: attributes }, ...sets],
  };
};

export const elementsDataPanelTemplate: BUI.StatefullComponent<
  ElementsDataPanelState
> = (state) => {
  const { components } = state;
  const fragments = components.get(OBC.FragmentsManager);
  const highlighter = components.get(OBF.Highlighter);

  const table = createTable<DataRow>("Select an element to see its data.");
  table.headersHidden = true;
  table.preserveStructureOnFilter = true;
  table.expandedLevels = 1;

  // Big selections (a whole storey) would take long to read: only the
  // first items are shown.
  const maxItems = 100;

  const showItems = async (modelIdMap: OBC.ModelIdMap) => {
    table.loading = true;
    const rows: BUI.TableGroupData<DataRow>[] = [];
    let total = 0;
    for (const [modelId, localIds] of Object.entries(modelIdMap)) {
      total += localIds.size;
      const model = fragments.list.get(modelId);
      const room = maxItems - rows.length;
      if (!model || room <= 0) continue;
      const ids = [...localIds].slice(0, room);
      const items = await model.getItemsData(ids, itemsDataConfig);
      rows.push(...items.map(itemRows));
    }
    if (total > rows.length) {
      rows.push({ data: { Name: `Showing ${rows.length} of ${total} items`, Value: "" } });
    }
    table.data = rows;
    table.loading = false;
  };

  highlighter.events.select.onHighlight.add(showItems);
  highlighter.events.select.onClear.add(() => {
    table.data = [];
  });

  const onSearch = (e: Event) => {
    table.queryString = (e.target as BUI.TextInput).value;
  };

  const onToggleExpanded = () => {
    table.expanded = !table.expanded;
  };

  return BUI.html`
    <bim-panel-section fixed icon=${appIcons.TASK} label="Selection Data">
      <div style="display: flex; gap: 0.375rem;">
        <bim-text-input @input=${onSearch} vertical placeholder="Search..." debounce="200"></bim-text-input>
        <bim-button style="flex: 0;" @click=${onToggleExpanded} icon=${appIcons.EXPAND}></bim-button>
        <bim-button style="flex: 0;" @click=${() => table.downloadData("ElementData", "tsv")} icon=${appIcons.EXPORT}><bim-tooltip><bim-label style="font-weight: bold;">Export Data</bim-label><bim-label style="white-space: normal; width: 14rem;">Export the shown properties to TSV.</bim-label></bim-tooltip></bim-button>
      </div>
      ${table}
    </bim-panel-section>
  `;
};
