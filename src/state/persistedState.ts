"use strict";

import powerbi from "powerbi-visuals-api";
import { CondFmtRule } from "../condFmt/condFmtRules";

export interface ExpandState {
    [nodeKey: string]: boolean;
}

export interface SortState {
    columnIndex: number;
    direction: "asc" | "desc";
}

export class PersistedState {
    private expandState: ExpandState = {};
    private columnWidths: { [queryName: string]: number } = {};
    private sortState: SortState | null = null;
    private condFmtRules: CondFmtRule[] = [];
    private columnOrder: string[] = [];
    private host: powerbi.extensibility.visual.IVisualHost;

    constructor(host: powerbi.extensibility.visual.IVisualHost) {
        this.host = host;
    }

    load(dataView: powerbi.DataView): void {
        const obj = dataView?.metadata?.objects?.["persistedState"] as any;
        if (!obj) return;

        try { if (obj.expandState) this.expandState = JSON.parse(obj.expandState as string); } catch { this.expandState = {}; }
        try { if (obj.columnWidths) this.columnWidths = JSON.parse(obj.columnWidths as string); } catch { this.columnWidths = {}; }
        try { if (obj.sortState) this.sortState = JSON.parse(obj.sortState as string); } catch { this.sortState = null; }
        try { if (obj.condFmtRules) this.condFmtRules = JSON.parse(obj.condFmtRules as string); } catch { this.condFmtRules = []; }
        try { if (obj.columnOrder) this.columnOrder = JSON.parse(obj.columnOrder as string); } catch { this.columnOrder = []; }
    }

    hasExpandState(nodeKey: string): boolean {
        return nodeKey in this.expandState;
    }

    isExpanded(nodeKey: string): boolean {
        return this.expandState[nodeKey] ?? false;
    }

    setExpanded(nodeKey: string, expanded: boolean): void {
        this.expandState[nodeKey] = expanded;
        this.persist("expandState", this.expandState);
    }

    getColumnWidth(queryName: string): number | undefined {
        return this.columnWidths[queryName];
    }

    setColumnWidth(queryName: string, width: number): void {
        this.columnWidths[queryName] = width;
        this.persist("columnWidths", this.columnWidths);
    }

    getSortState(): SortState | null {
        return this.sortState;
    }

    setSortState(state: SortState | null): void {
        this.sortState = state;
        this.persist("sortState", state);
    }

    getCondFmtRules(): CondFmtRule[] {
        return this.condFmtRules;
    }

    setCondFmtRules(rules: CondFmtRule[]): void {
        this.condFmtRules = rules;
        this.persist("condFmtRules", rules);
    }

    getColumnOrder(): string[] {
        return this.columnOrder;
    }

    setColumnOrder(order: string[]): void {
        this.columnOrder = order;
        this.persist("columnOrder", order);
    }

    private persist(property: string, value: unknown): void {
        this.host.persistProperties({
            merge: [{
                objectName: "persistedState",
                selector: null,
                properties: { [property]: JSON.stringify(value) }
            }]
        });
    }
}
