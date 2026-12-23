"use client";

import {
  TEMPLATE_DEFAULT_COLORS,
  type SocialBlock,
  type TableBlock,
} from "@repo/shared";
import { Button, Input, Select } from "@repo/ui/client";
import { Trash2 } from "lucide-react";
import { Fragment } from "react";
import { useBuilder } from "../builder-provider";
import { ColorPickerField } from "./color-picker-field";
import { BooleanField, UrlField } from "./fields";
import {
  addColumn,
  addRow,
  removeColumn,
  removeRow,
  setCell,
  setHeader,
  squareTable,
} from "./table-grid";

const SOCIAL_PLATFORMS = [
  "facebook",
  "twitter",
  "instagram",
  "linkedin",
  "youtube",
  "tiktok",
  "pinterest",
  "website",
  "email",
] as const;

type UpdateProps = (props: Record<string, unknown>) => void;

export function SocialLinksEditor({
  block,
  updateProps,
  canEdit,
}: {
  block: SocialBlock;
  updateProps: UpdateProps;
  canEdit: boolean;
}) {
  const { links } = block.props;

  return (
    <>
      {links.map((link, index) => (
        <div
          key={`${link.platform}-${index}`}
          className="space-y-2 rounded-md border border-border-subtle p-3"
        >
          <Select
            label="Platform"
            value={link.platform}
            onChange={(event) => {
              const platform = event.target.value;
              const next = [...links];
              const current = next[index];
              if (!current) {
                return;
              }
              next[index] = {
                ...current,
                platform: platform as typeof current.platform,
              };
              updateProps({ links: next });
            }}
            options={SOCIAL_PLATFORMS.map((platform) => ({
              value: platform,
              label: platform,
            }))}
          />
          <UrlField
            label="URL"
            value={link.url}
            disabled={!canEdit}
            onChange={(url) => {
              const next = [...links];
              const current = next[index];
              if (!current || url === undefined) {
                return;
              }
              next[index] = { ...current, url };
              updateProps({ links: next });
            }}
          />
        </div>
      ))}
      {canEdit ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            updateProps({
              links: [
                ...links,
                { platform: "website", url: "https://example.com" },
              ],
            })
          }
        >
          Add link
        </Button>
      ) : null}
    </>
  );
}

export function TableEditor({
  block,
  updateProps,
}: {
  block: TableBlock;
  updateProps: UpdateProps;
}) {
  const disabled = !useBuilder((s) => s.canEdit);
  const textColor = useBuilder((s) => s.content.settings.textColor);
  const table = block.props;
  const grid = squareTable(table);
  const { columns, rows } = grid;

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto">
        <div
          className="grid items-center gap-1.5 p-0.5"
          style={{
            gridTemplateColumns: `repeat(${columns.length}, minmax(96px, 1fr)) auto`,
          }}
        >
          {columns.map((column, index) => (
            <Input
              key={index}
              aria-label={`Column ${index + 1} header`}
              className="font-semibold"
              value={column.header}
              disabled={disabled}
              onChange={(event) =>
                updateProps(setHeader(grid, index, event.target.value))
              }
            />
          ))}
          <span />
          {rows.map((row, rowIndex) => (
            <Fragment key={rowIndex}>
              {row.map((cell, index) => (
                <Input
                  key={index}
                  aria-label={`Row ${rowIndex + 1}, column ${index + 1}`}
                  value={cell}
                  disabled={disabled}
                  onChange={(event) =>
                    updateProps(
                      setCell(grid, rowIndex, index, event.target.value),
                    )
                  }
                />
              ))}
              <Button
                variant="ghost"
                size="sm"
                icon
                aria-label={`Remove row ${rowIndex + 1}`}
                disabled={disabled}
                onClick={() => updateProps(removeRow(grid, rowIndex))}
              >
                <Trash2 />
              </Button>
            </Fragment>
          ))}
          {columns.length > 1
            ? columns.map((_, index) => (
                <Button
                  key={index}
                  variant="ghost"
                  size="sm"
                  icon
                  className="justify-self-center"
                  aria-label={`Remove column ${index + 1}`}
                  disabled={disabled}
                  onClick={() => updateProps(removeColumn(grid, index))}
                >
                  <Trash2 />
                </Button>
              ))
            : null}
        </div>
      </div>
      {disabled ? null : (
        <div className="flex gap-2">
          <Button size="sm" onClick={() => updateProps(addRow(grid))}>
            Add row
          </Button>
          <Button size="sm" onClick={() => updateProps(addColumn(grid))}>
            Add column
          </Button>
        </div>
      )}
      <ColorPickerField
        label="Header fill"
        value={table.headerBackgroundColor}
        fallback={TEMPLATE_DEFAULT_COLORS.pageBackground}
        disabled={disabled}
        onChange={(next) => updateProps({ headerBackgroundColor: next })}
      />
      <ColorPickerField
        label="Header text"
        value={table.headerTextColor}
        fallback={TEMPLATE_DEFAULT_COLORS.heading}
        disabled={disabled}
        onChange={(next) => updateProps({ headerTextColor: next })}
      />
      <BooleanField
        label="Stripes"
        checked={Boolean(table.striped)}
        disabled={disabled}
        onChange={(striped) => updateProps({ striped })}
      />
      <ColorPickerField
        label={table.striped ? "Stripe fill" : "Cell fill"}
        value={table.cellBackgroundColor}
        fallback={
          table.striped ? "#f9fafb" : TEMPLATE_DEFAULT_COLORS.contentBackground
        }
        disabled={disabled}
        onChange={(next) => updateProps({ cellBackgroundColor: next })}
      />
      <ColorPickerField
        label="Cell text"
        value={table.cellTextColor}
        fallback={textColor ?? TEMPLATE_DEFAULT_COLORS.text}
        disabled={disabled}
        onChange={(next) => updateProps({ cellTextColor: next })}
      />
      <BooleanField
        label="Borders"
        checked={Boolean(table.bordered)}
        disabled={disabled}
        onChange={(bordered) => updateProps({ bordered })}
      />
      {table.bordered ? (
        <ColorPickerField
          label="Border color"
          value={table.borderColor}
          fallback="#e5e7eb"
          disabled={disabled}
          onChange={(next) => updateProps({ borderColor: next })}
        />
      ) : null}
    </div>
  );
}
