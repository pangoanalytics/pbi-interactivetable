"use strict";

import powerbi from "powerbi-visuals-api";
import { ResolvedColumn } from "./columnUtils";

export interface TreeNode {
    key: string;               // stable key for expand state
    hierarchyValue: powerbi.PrimitiveValue;
    depth: number;
    children: TreeNode[];
    // Aggregated values keyed by tableIndex
    aggregatedValues: Map<number, powerbi.PrimitiveValue>;
    rawRows: powerbi.DataViewTableRow[];  // leaf rows belonging to this node
}

export function buildTree(
    tableRows: powerbi.DataViewTableRow[],
    hierarchyCols: ResolvedColumn[],
    flatCols: ResolvedColumn[],
    valueCols: ResolvedColumn[]
): TreeNode[] {
    if (!hierarchyCols.length) {
        // No hierarchy — return one leaf node per row
        return tableRows.map((row, i) => {
            const agg = new Map<number, powerbi.PrimitiveValue>();
            for (const col of [...flatCols, ...valueCols]) {
                agg.set(col.tableIndex, row[col.tableIndex]);
            }
            return {
                key: String(i),
                hierarchyValue: null,
                depth: 0,
                children: [],
                aggregatedValues: agg,
                rawRows: [row]
            };
        });
    }

    const root: TreeNode[] = [];
    // Map from path string -> TreeNode for O(1) lookup
    const nodeMap = new Map<string, TreeNode>();

    for (const row of tableRows) {
        let parentList = root;
        let pathSoFar = "";

        for (let d = 0; d < hierarchyCols.length; d++) {
            const col = hierarchyCols[d];
            const val = row[col.tableIndex];
            const keyPart = String(val ?? "(Blank)");
            pathSoFar = pathSoFar ? pathSoFar + "\x1F" + keyPart : keyPart;

            let node = nodeMap.get(pathSoFar);
            if (!node) {
                node = {
                    key: pathSoFar,
                    hierarchyValue: val,
                    depth: d,
                    children: [],
                    aggregatedValues: new Map(),
                    rawRows: []
                };
                nodeMap.set(pathSoFar, node);
                parentList.push(node);
            }

            node.rawRows.push(row);
            parentList = node.children;
        }
    }

    // Aggregate flat + value cols for every node
    aggregateTree(root, flatCols, valueCols);
    return root;
}

function aggregateTree(
    nodes: TreeNode[],
    flatCols: ResolvedColumn[],
    valueCols: ResolvedColumn[]
): void {
    for (const node of nodes) {
        if (node.children.length) {
            aggregateTree(node.children, flatCols, valueCols);
        }
        // Aggregate flat cols (use first/last/min/max per setting)
        for (const col of flatCols) {
            node.aggregatedValues.set(col.tableIndex, aggregate(node.rawRows, col));
        }
        // Aggregate value cols
        for (const col of valueCols) {
            node.aggregatedValues.set(col.tableIndex, aggregate(node.rawRows, col));
        }
    }
}

function aggregate(rows: powerbi.DataViewTableRow[], col: ResolvedColumn): powerbi.PrimitiveValue {
    if (!rows.length) return null;

    const method = col.aggregation;
    const vals = rows.map(r => r[col.tableIndex]);

    switch (method) {
        case "first": return vals[0] ?? null;
        case "last":  return vals[vals.length - 1] ?? null;
        case "min": {
            const nums = vals.filter(v => typeof v === "number") as number[];
            return nums.length ? Math.min(...nums) : (vals[0] ?? null);
        }
        case "max": {
            const nums = vals.filter(v => typeof v === "number") as number[];
            return nums.length ? Math.max(...nums) : (vals[0] ?? null);
        }
        case "sum": {
            const nums = vals.filter(v => typeof v === "number") as number[];
            return nums.length ? nums.reduce((a, b) => a + b, 0) : null;
        }
        case "avg": {
            const nums = vals.filter(v => typeof v === "number") as number[];
            return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
        }
        case "count": return vals.filter(v => v !== null && v !== undefined).length;
        default: return vals[0] ?? null;
    }
}

export function filterTree(
    nodes: TreeNode[],
    columnFilters: Map<number, string>,
    columnRangeFilters: Map<number, { min: string; max: string }>
): TreeNode[] {
    if (columnFilters.size === 0 && columnRangeFilters.size === 0) return nodes;

    function nodePassesFilters(node: TreeNode): boolean {
        for (const [colIdx, filterVal] of columnFilters) {
            if (filterVal === "") continue;
            const val = node.aggregatedValues.get(colIdx);
            if (val === null || val === undefined) return false;
            if (String(val).toLowerCase() !== filterVal.toLowerCase()) return false;
        }
        for (const [colIdx, range] of columnRangeFilters) {
            if (range.min === "" && range.max === "") continue;
            const val = node.aggregatedValues.get(colIdx);
            if (val === null || val === undefined) continue;
            const numVal = typeof val === "number" ? val : Number(val);
            if (!isNaN(numVal)) {
                if (range.min !== "" && numVal < Number(range.min)) return false;
                if (range.max !== "" && numVal > Number(range.max)) return false;
            } else {
                const strVal = String(val);
                if (range.min !== "" && strVal < range.min) return false;
                if (range.max !== "" && strVal > range.max) return false;
            }
        }
        return true;
    }

    // Every node is tested against its own aggregated value.
    // A node that fails is dropped along with all its children — no container exceptions.
    // A node that passes has its children recursively filtered too.
    function filterNodes(list: TreeNode[]): TreeNode[] {
        const result: TreeNode[] = [];
        for (const node of list) {
            if (!nodePassesFilters(node)) continue;
            if (node.children.length === 0) {
                result.push(node);
            } else {
                result.push({ ...node, children: filterNodes(node.children) });
            }
        }
        return result;
    }

    return filterNodes(nodes);
}

export function computeMinMaxFromTree(
    nodes: TreeNode[],
    tableIndex: number
): { min: number; max: number } {
    let min = Infinity, max = -Infinity;

    function walk(list: TreeNode[]) {
        for (const n of list) {
            if (!n.children.length) {
                const v = n.aggregatedValues.get(tableIndex);
                if (typeof v === "number") {
                    if (v < min) min = v;
                    if (v > max) max = v;
                }
            }
            if (n.children.length) walk(n.children);
        }
    }
    walk(nodes);
    return { min: min === Infinity ? 0 : min, max: max === -Infinity ? 0 : max };
}
