import type { TableBlock } from "@repo/shared";

export type TableGrid = Pick<TableBlock["props"], "columns" | "rows">;

/** Pads headers and rows to the widest one, so no stored cell is hidden. */
export function squareTable({ columns, rows }: TableGrid): TableGrid {
  const width = Math.max(columns.length, ...rows.map((row) => row.length));
  const indexes = Array.from({ length: width }, (_, index) => index);

  return {
    columns: indexes.map((index) => columns[index] ?? { header: "" }),
    rows: rows.map((row) => indexes.map((index) => row[index] ?? "")),
  };
}

export function setHeader(
  { columns, rows }: TableGrid,
  index: number,
  header: string,
): TableGrid {
  return {
    columns: columns.map((column, i) =>
      i === index ? { ...column, header } : column,
    ),
    rows,
  };
}

export function setCell(
  { columns, rows }: TableGrid,
  rowIndex: number,
  index: number,
  text: string,
): TableGrid {
  return {
    columns,
    rows: rows.map((row, r) =>
      r === rowIndex ? row.map((cell, i) => (i === index ? text : cell)) : row,
    ),
  };
}

export function addColumn({ columns, rows }: TableGrid): TableGrid {
  return {
    columns: [...columns, { header: `Column ${columns.length + 1}` }],
    rows: rows.map((row) => [...row, ""]),
  };
}

export function removeColumn(
  { columns, rows }: TableGrid,
  index: number,
): TableGrid {
  return {
    columns: columns.filter((_, i) => i !== index),
    rows: rows.map((row) => row.filter((_, i) => i !== index)),
  };
}

export function addRow({ columns, rows }: TableGrid): TableGrid {
  return { columns, rows: [...rows, columns.map(() => "")] };
}

export function removeRow({ columns, rows }: TableGrid, index: number): TableGrid {
  return { columns, rows: rows.filter((_, i) => i !== index) };
}
