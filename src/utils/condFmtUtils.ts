"use strict";

import { CondFmtRule } from "../condFmt/condFmtRules";
import { ResolvedColumn } from "./columnUtils";

export interface CondFmtResult {
    fontColor: string;
    backgroundColor: string;
    fontBold: boolean;
    fontItalic: boolean;
    icon: string;
    imageUrl: string;
    applyTo: "cell" | "row";
}

export interface CondFmtMatch {
    cellRules: Map<string, CondFmtResult[]>;
    rowRules: CondFmtResult[];
}

export function evaluateCondFmt(
    rules: CondFmtRule[],
    allCols: ResolvedColumn[],
    rowValues: Map<number, powerbi.PrimitiveValue>
): CondFmtMatch {
    const cellRules = new Map<string, CondFmtResult[]>();
    const rowRules: CondFmtResult[] = [];

    for (const rule of rules) {
        if (!rule.enabled) continue;

        const target = (rule.targetColumn ?? "").trim();
        if (!target) continue;

        const col = allCols.find(c => c.displayName.toLowerCase() === target.toLowerCase());
        if (!col) continue;

        const rawVal = rowValues.get(col.tableIndex);
        if (!conditionMatches(rule.condition, rawVal, rule.conditionValue)) continue;

        const result: CondFmtResult = {
            fontColor: rule.fontColor ?? "",
            backgroundColor: rule.backgroundColor ?? "",
            fontBold: !!rule.fontBold,
            fontItalic: !!rule.fontItalic,
            icon: rule.icon ?? "none",
            imageUrl: (rule.imageUrl ?? "").trim(),
            applyTo: (rule.applyTo === "row") ? "row" : "cell"
        };

        if (result.applyTo === "row") {
            rowRules.push(result);
        } else {
            const existing = cellRules.get(col.displayName) ?? [];
            existing.push(result);
            cellRules.set(col.displayName, existing);
        }
    }

    return { cellRules, rowRules };
}

function conditionMatches(condition: string, rawVal: powerbi.PrimitiveValue, condVal: string): boolean {
    if (condition === "always") return true;
    if (rawVal === null || rawVal === undefined) return false;

    if (condition === "contains") {
        return String(rawVal).toLowerCase().includes(condVal.toLowerCase());
    }

    const numRaw = Number(rawVal);
    const numCond = Number(condVal);
    const bothNumeric = !isNaN(numRaw) && !isNaN(numCond) && condVal !== "";

    if (bothNumeric) {
        switch (condition) {
            case "gt":  return numRaw > numCond;
            case "gte": return numRaw >= numCond;
            case "lt":  return numRaw < numCond;
            case "lte": return numRaw <= numCond;
            case "eq":  return numRaw === numCond;
            case "neq": return numRaw !== numCond;
        }
    } else {
        const strRaw = String(rawVal).toLowerCase();
        const strCond = condVal.toLowerCase();
        switch (condition) {
            case "eq":  return strRaw === strCond;
            case "neq": return strRaw !== strCond;
            case "gt":  return strRaw > strCond;
            case "gte": return strRaw >= strCond;
            case "lt":  return strRaw < strCond;
            case "lte": return strRaw <= strCond;
        }
    }
    return false;
}

export function applyCondFmtToCell(td: HTMLElement, results: CondFmtResult[]): void {
    for (const r of results) {
        if (r.fontColor) td.style.color = r.fontColor;
        if (r.backgroundColor) td.style.backgroundColor = r.backgroundColor;
        if (r.fontBold) td.style.fontWeight = "bold";
        if (r.fontItalic) td.style.fontStyle = "italic";
    }
}

export function applyCondFmtToRow(tr: HTMLElement, results: CondFmtResult[]): void {
    for (const r of results) {
        if (r.backgroundColor) tr.style.backgroundColor = r.backgroundColor;
        const cells = tr.querySelectorAll("td");
        cells.forEach(td => {
            if (r.fontColor) (td as HTMLElement).style.color = r.fontColor;
            if (r.fontBold) (td as HTMLElement).style.fontWeight = "bold";
            if (r.fontItalic) (td as HTMLElement).style.fontStyle = "italic";
        });
    }
}

export function prependIconOrImage(td: HTMLElement, results: CondFmtResult[]): void {
    for (let i = results.length - 1; i >= 0; i--) {
        const r = results[i];
        const anchor = td.firstChild ?? null;

        if (r.imageUrl && /^https:\/\//i.test(r.imageUrl)) {
            const img = document.createElement("img");
            img.src = r.imageUrl;
            img.alt = "";
            img.style.height = "16px";
            img.style.verticalAlign = "middle";
            img.style.marginRight = "3px";
            td.insertBefore(img, anchor);
        } else if (r.icon && r.icon !== "none") {
            const iconSpan = document.createElement("span");
            iconSpan.className = "it-cond-icon";
            iconSpan.textContent = r.icon;
            td.insertBefore(iconSpan, anchor);
        }
    }
}
