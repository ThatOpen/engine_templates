import * as BUI from "@thatopen/ui";

/**
 * Creates an empty `bim-table` that shows `emptyMessage` while it has no rows.
 * The panels fill it by setting `table.data`.
 */
export const createTable = <T extends BUI.TableRowData>(emptyMessage: string) => {
  const table = document.createElement("bim-table") as BUI.Table<T>;
  const empty = document.createElement("bim-label");
  empty.slot = "missing-data";
  empty.textContent = emptyMessage;
  empty.style.whiteSpace = "normal";
  table.append(empty);
  return table;
};
