"use strict";

export interface CondFmtRule {
    id: string;
    enabled: boolean;
    ruleName: string;
    targetColumn: string;   // display name of target column
    condition: string;      // "always" | "gt" | "gte" | "lt" | "lte" | "eq" | "neq" | "contains"
    conditionValue: string;
    applyTo: "cell" | "row";
    fontColor: string;
    backgroundColor: string;
    fontBold: boolean;
    fontItalic: boolean;
    icon: string;           // unicode char or "none"
    imageUrl: string;
}

export const CONDITIONS = [
    { value: "always",   label: "Always" },
    { value: "gt",       label: "> Greater than" },
    { value: "gte",      label: "≥ Greater or equal" },
    { value: "lt",       label: "< Less than" },
    { value: "lte",      label: "≤ Less or equal" },
    { value: "eq",       label: "= Equal to" },
    { value: "neq",      label: "≠ Not equal to" },
    { value: "contains", label: "Contains (text)" }
];

export const ICONS = [
    { value: "none", label: "None" },
    { value: "▲",   label: "▲ Up" },
    { value: "▼",   label: "▼ Down" },
    { value: "►",   label: "► Right" },
    { value: "◄",   label: "◄ Left" },
    { value: "●",   label: "● Circle" },
    { value: "■",   label: "■ Square" },
    { value: "◆",   label: "◆ Diamond" },
    { value: "★",   label: "★ Star" },
    { value: "✓",   label: "✓ Check" },
    { value: "✗",   label: "✗ Cross" },
    { value: "⚠",   label: "⚠ Warning" },
    { value: "ℹ",   label: "ℹ Info" },
    { value: "🔴",  label: "🔴 Red" },
    { value: "🟡",  label: "🟡 Yellow" },
    { value: "🟢",  label: "🟢 Green" }
];

export const MAX_RULES = 10;

export function makeEmptyRule(): CondFmtRule {
    const arr = new Uint32Array(2);
    window.crypto.getRandomValues(arr);
    const id = arr[0].toString(36) + arr[1].toString(36);
    return {
        id,
        enabled: true,
        ruleName: "",
        targetColumn: "",
        condition: "always",
        conditionValue: "",
        applyTo: "cell",
        fontColor: "",
        backgroundColor: "",
        fontBold: false,
        fontItalic: false,
        icon: "none",
        imageUrl: ""
    };
}
