import { describe, expect, it } from "vitest";
import {
  addColumn,
  addRow,
  removeColumn,
  setCell,
  setHeader,
  squareTable,
  type TableGrid,
} from "./table-grid";

const grid: TableGrid = {
  columns: [
    { header: "Name", align: "right", width: 120 },
    { header: "Address", align: "center" },
  ],
  rows: [
    ["Ann", "1 Hill Road"],
    ["Bob", "2 Hill Road"],
  ],
};

describe("table grid", () => {
  it("keeps commas in a cell and leaves the other cells alone", () => {
    expect(setCell(grid, 1, 1, "12 Mill Lane, Unit 4").rows).toEqual([
      ["Ann", "1 Hill Road"],
      ["Bob", "12 Mill Lane, Unit 4"],
    ]);
  });

  it("keeps a column's align and width when its header changes", () => {
    expect(setHeader(grid, 0, "Name, title").columns[0]).toEqual({
      header: "Name, title",
      align: "right",
      width: 120,
    });
  });

  it("keeps every row as long as the header", () => {
    const wider = addRow(addColumn(grid));
    expect(wider.columns).toHaveLength(3);
    expect(wider.rows.map((row) => row.length)).toEqual([3, 3, 3]);

    expect(removeColumn(grid, 0)).toEqual({
      columns: [{ header: "Address", align: "center" }],
      rows: [["1 Hill Road"], ["2 Hill Road"]],
    });
  });

  it("squares a stored table without dropping cells", () => {
    expect(
      squareTable({
        columns: [{ header: "Name" }, { header: "Address" }],
        rows: [["Ann", "12 Mill Lane", "Unit 4"], ["Bob"]],
      }),
    ).toEqual({
      columns: [{ header: "Name" }, { header: "Address" }, { header: "" }],
      rows: [
        ["Ann", "12 Mill Lane", "Unit 4"],
        ["Bob", "", ""],
      ],
    });
  });
});
