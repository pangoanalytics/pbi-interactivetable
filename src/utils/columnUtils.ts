"use strict";

import powerbi from "powerbi-visuals-api";
import { AnyColumnCard, HierarchyColumnCard, FlatColumnCard, ValueColumnCard } from "../settings";

export type ColumnRole = "hierarchy" | "column" | "value";

export interface ResolvedColumn {
    source: powerbi.DataViewMetadataColumn;
    tableIndex: number;
    role: ColumnRole;
    visible: boolean;
    displayName: string;
    // Font
    fontSize: number;
    fontColor: string;
    fontBold: boolean;
    fontItalic: boolean;
    fontUnderline: boolean;
    alignment: string;
    // Aggregation
    aggregation: string;
    // Data bar (value columns only)
    isDataBar: boolean;
    barColor: string;
    // Number formatting (value columns only)
    decimalPlaces: number;
    prefix: string;
    suffix: string;
    displayUnits: string;
    thousandsSeparator: boolean;
    // Fixed width (0 = auto)
    columnWidth: number;
}

export interface ColumnLayout {
    hierarchyCols: ResolvedColumn[];
    flatCols: ResolvedColumn[];
    valueCols: ResolvedColumn[];
}

function applyPersistedOrder(cols: ResolvedColumn[], persistedOrder: string[]): ResolvedColumn[] {
    if (!persistedOrder.length) return cols;
    const indexMap = new Map(persistedOrder.map((qn, i) => [qn, i]));
    return [...cols].sort((a, b) => {
        const ia = indexMap.get(a.source.queryName ?? "") ?? 999;
        const ib = indexMap.get(b.source.queryName ?? "") ?? 999;
        return ia - ib;
    });
}

export function resolveAllColumns(
    metaCols: powerbi.DataViewMetadataColumn[],
    columnCards: AnyColumnCard[],
    persistedColumnOrder: string[] = []
): ColumnLayout {
    const resolved: ResolvedColumn[] = metaCols.map((source, tableIndex) => {
        const card = columnCards[tableIndex];
        const roles = source.roles ?? {};
        const role: ColumnRole = roles["rows"] ? "hierarchy"
            : roles["columns"] ? "column"
            : "value";

        const isValue = card instanceof ValueColumnCard;
        const isFlat = card instanceof FlatColumnCard;
        const isHierarchy = card instanceof HierarchyColumnCard;

        return {
            source,
            tableIndex,
            role,
            visible: card ? card.showColumn.value : true,
            displayName: (card && card.displayNameOverride.value) || source.displayName,
            fontSize: card ? card.fontSize.value : 12,
            fontColor: card ? String(card.fontColor.value?.value ?? "#000000") : "#000000",
            fontBold: card ? card.fontBold.value : false,
            fontItalic: card ? card.fontItalic.value : false,
            fontUnderline: card ? card.fontUnderline.value : false,
            alignment: card ? String(card.alignment.value?.value ?? "auto") : "auto",
            aggregation: (card && (isFlat || isValue || isHierarchy === false))
                ? String((card as FlatColumnCard | ValueColumnCard).aggregation?.value?.value ?? "first")
                : "first",
            isDataBar: isValue ? (card as ValueColumnCard).isDataBar.value : false,
            barColor: isValue ? String((card as ValueColumnCard).barColor.value?.value ?? "#4472C4") : "#4472C4",
            decimalPlaces: isValue ? (card as ValueColumnCard).decimalPlaces.value : 2,
            prefix: isValue ? ((card as ValueColumnCard).prefix.value ?? "") : "",
            suffix: isValue ? ((card as ValueColumnCard).suffix.value ?? "") : "",
            displayUnits: isValue ? String((card as ValueColumnCard).displayUnits.value?.value ?? "none") : "none",
            thousandsSeparator: isValue ? (card as ValueColumnCard).thousandsSeparator.value : true,
            columnWidth: card ? card.columnWidth.value : 0
        };
    });

    // All roles: apply persisted drag order from the visual's column headers.
    // If no persisted order, metaCols order (tableIndex) is used as fallback.
    const hierarchyCols = applyPersistedOrder(resolved.filter(c => c.role === "hierarchy" && c.visible), persistedColumnOrder);
    const flatCols      = applyPersistedOrder(resolved.filter(c => c.role === "column"    && c.visible), persistedColumnOrder);
    const valueCols     = applyPersistedOrder(resolved.filter(c => c.role === "value"     && c.visible), persistedColumnOrder);

    return { hierarchyCols, flatCols, valueCols };
}

// ISO date string pattern: "2024-01-15T04:00:00.000Z" or "2024-01-15"
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2}))?/;

export function formatValue(value: powerbi.PrimitiveValue, col: ResolvedColumn): string {
    if (value === null || value === undefined) return "";

    const isDateCol = col.source.type?.dateTime || (col.source.type as any)?.date;

    if (value instanceof Date) {
        return formatDateParts(
            value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate(),
            value.getUTCHours(), value.getUTCMinutes(), value.getUTCSeconds(),
            col.source.format
        );
    }
    if (typeof value === "string" && isDateCol) {
        const m = ISO_DATE_RE.exec(value);
        if (m) {
            return formatDateParts(
                +m[1], +m[2], +m[3],
                +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0),
                col.source.format
            );
        }
    }
    if (typeof value === "number" && isDateCol) {
        const d = new Date(value);
        return formatDateParts(
            d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(),
            d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(),
            col.source.format
        );
    }
    if (typeof value === "number" && col.role === "value") {
        return formatNumber(value, col);
    }
    return String(value);
}

function formatDateParts(
    y: number, M: number, d: number,
    H: number, m: number, s: number,
    formatStr?: string
): string {
    if (!formatStr) {
        return `${y}-${String(M).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }

    const pad = (n: number) => String(n).padStart(2, "0");
    const monthNames = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    const monthShort = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

    return formatStr
        .replace(/yyyy/g, String(y))
        .replace(/yy/g, String(y).slice(-2))
        .replace(/MMMM/g, monthNames[M - 1] ?? "")
        .replace(/MMM/g, monthShort[M - 1] ?? "")
        .replace(/MM/g, pad(M))
        .replace(/M/g, String(M))
        .replace(/dd/g, pad(d))
        .replace(/d/g, String(d))
        .replace(/HH/g, pad(H))
        .replace(/H/g, String(H))
        .replace(/hh/g, pad(H % 12 || 12))
        .replace(/h/g, String(H % 12 || 12))
        .replace(/mm/g, pad(m))
        .replace(/ss/g, pad(s))
        .replace(/tt/g, H < 12 ? "AM" : "PM")
        .replace(/\\(.)/g, "$1");  // unescape .NET literal chars: \- \/ etc.
}

export function formatNumber(value: number, col: ResolvedColumn): string {
    let num = value;
    let unitSuffix = "";

    switch (col.displayUnits) {
        case "thousands": num = value / 1_000; unitSuffix = "K"; break;
        case "millions":  num = value / 1_000_000; unitSuffix = "M"; break;
        case "billions":  num = value / 1_000_000_000; unitSuffix = "B"; break;
    }

    const formatted = col.thousandsSeparator
        ? num.toLocaleString(undefined, { minimumFractionDigits: col.decimalPlaces, maximumFractionDigits: col.decimalPlaces })
        : num.toFixed(col.decimalPlaces);

    return (col.prefix ?? "") + formatted + unitSuffix + (col.suffix ?? "");
}
