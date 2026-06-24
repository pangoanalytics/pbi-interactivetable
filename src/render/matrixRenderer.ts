"use strict";

import powerbi from "powerbi-visuals-api";
import { TreeNode, computeMinMaxFromTree } from "../utils/treeBuilder";
import { ResolvedColumn, ColumnLayout, formatNumber, formatValue } from "../utils/columnUtils";
import { PersistedState } from "../state/persistedState";
import { TableSettingsCard } from "../settings";
import { CondFmtRule } from "../condFmt/condFmtRules";
import { renderDataBarCell } from "./dataBarRenderer";
import {
    evaluateCondFmt, applyCondFmtToCell, applyCondFmtToRow, prependIconOrImage
} from "../utils/condFmtUtils";

const INDENT_PX = 20;

export interface MatrixRenderMeta {
    layout: ColumnLayout;
}

interface RenderContext {
    tbody: HTMLTableSectionElement;
    layout: ColumnLayout;
    allCols: ResolvedColumn[];
    maxDepth: number;
    persistedState: PersistedState;
    tableSettings: TableSettingsCard;
    condFmtRules: CondFmtRule[];
    minMax: Map<number, { min: number; max: number }>;
    rowIndex: { value: number };
    tooltipService: powerbi.extensibility.ITooltipService;
    onToggle: () => void;
}

export function renderMatrix(
    tbody: HTMLTableSectionElement,
    tree: TreeNode[],
    layout: ColumnLayout,
    tableSettings: TableSettingsCard,
    condFmtRules: CondFmtRule[],
    persistedState: PersistedState,
    defaultExpandLevel: number,
    tooltipService: powerbi.extensibility.ITooltipService,
    onToggle: () => void
): MatrixRenderMeta {
    while (tbody.firstChild) tbody.removeChild(tbody.firstChild);

    const { hierarchyCols, flatCols, valueCols } = layout;
    const allCols = [...hierarchyCols, ...flatCols, ...valueCols];
    const maxDepth = hierarchyCols.length;

    const minMax = new Map<number, { min: number; max: number }>();
    for (const col of [...flatCols, ...valueCols]) {
        if (col.isDataBar) {
            minMax.set(col.tableIndex, computeMinMaxFromTree(tree, col.tableIndex));
        }
    }

    const ctx: RenderContext = {
        tbody, layout, allCols, maxDepth,
        persistedState, tableSettings, condFmtRules,
        minMax, rowIndex: { value: 0 }, tooltipService, onToggle
    };

    renderNodes(ctx, tree, defaultExpandLevel);
    return { layout };
}

function renderNodes(ctx: RenderContext, nodes: TreeNode[], defaultExpandLevel: number): void {
    for (const node of nodes) {
        const hasChildren = node.children.length > 0;
        const isLeaf = !hasChildren;

        const expanded = ctx.persistedState.hasExpandState(node.key)
            ? ctx.persistedState.isExpanded(node.key)
            : node.depth < defaultExpandLevel;

        const isEven = ctx.rowIndex.value % 2 === 0;
        ctx.rowIndex.value++;

        const tr = document.createElement("tr");
        tr.className = "it-row" + (!isEven && ctx.tableSettings.bandedRows.value ? " it-row-banded" : "");
        if (!isEven && ctx.tableSettings.bandedRows.value) {
            tr.style.backgroundColor = ctx.tableSettings.bandColor.value?.value ?? "#F5F5F5";
        }

        // ── Evaluate conditional formatting for this row ──────────────────────
        // Augment aggregatedValues with hierarchy values so condFmt can target hierarchy columns
        const augmentedValues = new Map(node.aggregatedValues);
        ctx.layout.hierarchyCols.forEach((hCol, depth) => {
            if (depth === node.depth) {
                augmentedValues.set(hCol.tableIndex, node.hierarchyValue as powerbi.PrimitiveValue);
            }
        });
        const cfMatch = evaluateCondFmt(ctx.condFmtRules, ctx.allCols, augmentedValues);

        // ── Expander + hierarchy label (only when hierarchy columns exist) ────
        if (ctx.maxDepth > 0) {
            const tdExp = document.createElement("td");
            tdExp.className = "it-td-expander";
            tdExp.style.paddingLeft = (node.depth * INDENT_PX + 4) + "px";
            if (hasChildren) {
                const btn = document.createElement("span");
                btn.className = "it-expander-btn";
                btn.textContent = expanded ? "−" : "+";
                btn.title = expanded ? "Collapse" : "Expand";
                btn.setAttribute("role", "button");
                btn.setAttribute("tabindex", "0");
                btn.setAttribute("aria-expanded", String(expanded));
                const toggleExpand = () => {
                    ctx.persistedState.setExpanded(node.key, !ctx.persistedState.isExpanded(node.key));
                    ctx.onToggle();
                };
                btn.addEventListener("click", toggleExpand);
                btn.addEventListener("keydown", (e: KeyboardEvent) => {
                    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleExpand(); }
                });
                tdExp.appendChild(btn);
            }
            tr.appendChild(tdExp);

            const tdLabel = document.createElement("td");
            tdLabel.className = "it-td-hierarchy";
            const hierCol = ctx.layout.hierarchyCols[node.depth];
            if (hierCol) {
                applyCellStyle(tdLabel, hierCol);
                if (hasChildren && !hierCol.fontBold) tdLabel.style.fontWeight = "600";
                const cfCell = cfMatch.cellRules.get(hierCol.displayName);
                if (cfCell) applyCondFmtToCell(tdLabel, cfCell);
            } else {
                tdLabel.style.fontWeight = hasChildren ? "600" : "normal";
            }
            const labelText = (node.hierarchyValue !== null && node.hierarchyValue !== undefined)
                ? (hierCol ? formatValue(node.hierarchyValue, hierCol) : String(node.hierarchyValue))
                : "(Blank)";
            const labelSpan = document.createElement("span");
            labelSpan.textContent = labelText;
            tdLabel.appendChild(labelSpan);
            if (hierCol) {
                const cfCell = cfMatch.cellRules.get(hierCol.displayName);
                if (cfCell) prependIconOrImage(tdLabel, cfCell);
                addTooltip(tdLabel, hierCol, labelText, ctx.tooltipService);
            }
            tr.appendChild(tdLabel);
        }

        // ── Flat column cells ─────────────────────────────────────────────────
        for (const col of ctx.layout.flatCols) {
            const td = document.createElement("td");
            td.className = "it-td-col-field it-td-value";
            applyCellStyle(td, col);
            const val = node.aggregatedValues.get(col.tableIndex);
            const displayVal = (val !== null && val !== undefined) ? formatValue(val, col) : "";
            if (val !== null && val !== undefined) {
                if (col.isDataBar && isLeaf) {
                    const mm = ctx.minMax.get(col.tableIndex) ?? { min: 0, max: 0 };
                    renderDataBarCell(td, typeof val === "number" ? val : null, col, mm.min, mm.max);
                } else {
                    const cellSpan = document.createElement("span");
                    cellSpan.textContent = displayVal;
                    td.appendChild(cellSpan);
                }
            }
            const cfCell = cfMatch.cellRules.get(col.displayName);
            if (cfCell) { applyCondFmtToCell(td, cfCell); prependIconOrImage(td, cfCell); }
            addTooltip(td, col, displayVal, ctx.tooltipService);
            tr.appendChild(td);
        }

        // ── Value cells ───────────────────────────────────────────────────────
        for (const col of ctx.layout.valueCols) {
            const td = document.createElement("td");
            td.className = "it-td-value";
            const val = node.aggregatedValues.get(col.tableIndex);
            const numVal = typeof val === "number" ? val : null;
            const displayVal = (val !== null && val !== undefined) ? formatValue(val, col) : "";
            if (col.isDataBar && isLeaf) {
                const mm = ctx.minMax.get(col.tableIndex) ?? { min: 0, max: 0 };
                renderDataBarCell(td, numVal, col, mm.min, mm.max);
            } else {
                applyCellStyle(td, col);
                if (val !== null && val !== undefined) {
                    const valSpan = document.createElement("span");
                    valSpan.textContent = displayVal;
                    td.appendChild(valSpan);
                }
            }
            const cfCell = cfMatch.cellRules.get(col.displayName);
            if (cfCell) { applyCondFmtToCell(td, cfCell); prependIconOrImage(td, cfCell); }
            addTooltip(td, col, displayVal, ctx.tooltipService);
            tr.appendChild(td);
        }

        ctx.tbody.appendChild(tr);

        // Apply row-level condFmt after all cells are appended
        if (cfMatch.rowRules.length > 0) applyCondFmtToRow(tr, cfMatch.rowRules);

        if (hasChildren && expanded) {
            renderNodes(ctx, node.children, defaultExpandLevel);
        }
    }
}

function addTooltip(
    td: HTMLElement,
    col: ResolvedColumn,
    displayValue: string,
    tooltipService: powerbi.extensibility.ITooltipService
): void {
    td.addEventListener("mousemove", (e: MouseEvent) => {
        tooltipService.show({
            dataItems: [{ displayName: col.displayName, value: displayValue }],
            identities: [],
            coordinates: [e.clientX, e.clientY],
            isTouchEvent: false
        });
    });
    td.addEventListener("mouseleave", () => tooltipService.hide({ immediately: false, isTouchEvent: false }));
}

function applyCellStyle(td: HTMLTableCellElement, col: ResolvedColumn): void {
    td.style.fontSize = col.fontSize + "px";
    td.style.color = col.fontColor;
    td.style.fontWeight = col.fontBold ? "bold" : "normal";
    td.style.fontStyle = col.fontItalic ? "italic" : "normal";
    td.style.textDecoration = col.fontUnderline ? "underline" : "none";
    const isNumeric = col.source.type?.numeric === true;
    td.style.textAlign = col.alignment === "auto" ? (isNumeric ? "right" : "left") : col.alignment;
}
