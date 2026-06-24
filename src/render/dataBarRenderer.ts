"use strict";

import { ResolvedColumn } from "../utils/columnUtils";

export function renderDataBarCell(
    td: HTMLTableCellElement,
    value: number | null,
    col: ResolvedColumn,
    min: number,
    max: number
): void {
    td.style.position = "relative";
    td.style.padding = "0";
    td.style.overflow = "hidden";

    const range = max - min || 1;
    const pct = value !== null ? Math.max(0, Math.min(100, ((value - min) / range) * 100)) : 0;

    const bar = document.createElement("div");
    bar.className = "it-bar";
    bar.style.position = "absolute";
    bar.style.left = "0";
    bar.style.top = "0";
    bar.style.bottom = "0";
    bar.style.width = pct + "%";
    bar.style.backgroundColor = col.barColor;
    bar.style.opacity = "0.3";
    bar.style.pointerEvents = "none";

    const label = document.createElement("span");
    label.className = "it-bar-label";
    label.style.position = "relative";
    label.style.display = "block";
    label.style.textAlign = "right";
    label.style.padding = "4px 8px";
    label.style.fontSize = col.fontSize + "px";
    label.style.color = col.fontColor;
    label.style.fontWeight = col.fontBold ? "bold" : "normal";
    label.style.fontStyle = col.fontItalic ? "italic" : "normal";
    label.style.textDecoration = col.fontUnderline ? "underline" : "none";
    label.textContent = value !== null ? formatValue(value) : "";

    td.appendChild(bar);
    td.appendChild(label);
}

function formatValue(value: number): string {
    if (Math.abs(value) >= 1_000_000) return (value / 1_000_000).toFixed(1) + "M";
    if (Math.abs(value) >= 1_000) return (value / 1_000).toFixed(1) + "K";
    return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}
