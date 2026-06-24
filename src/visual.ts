"use strict";

import powerbi from "powerbi-visuals-api";
import { FormattingSettingsService } from "powerbi-visuals-utils-formattingmodel";
import "./../style/visual.less";

import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions = powerbi.extensibility.visual.VisualUpdateOptions;
import IVisual = powerbi.extensibility.visual.IVisual;
import IVisualEventService = powerbi.extensibility.IVisualEventService;
import ISelectionManager = powerbi.extensibility.ISelectionManager;
import ITooltipService = powerbi.extensibility.ITooltipService;

import { VisualFormattingSettingsModel } from "./settings";
import { PersistedState } from "./state/persistedState";
import { resolveAllColumns } from "./utils/columnUtils";
import { buildTree, filterTree } from "./utils/treeBuilder";
import { renderHeader } from "./render/headerRenderer";
import { renderMatrix } from "./render/matrixRenderer";
import { CondFmtPanel } from "./condFmt/condFmtPanel";

export class Visual implements IVisual {
    private host: powerbi.extensibility.visual.IVisualHost;
    private events: IVisualEventService;
    private selectionManager: ISelectionManager;
    private tooltipService: ITooltipService;

    private container: HTMLElement;
    private landingPage: HTMLElement;
    private searchWrapper: HTMLElement;
    private searchInput: HTMLInputElement;
    private tableWrapper: HTMLElement;
    private table: HTMLTableElement;
    private colgroup: HTMLElement;
    private thead: HTMLTableSectionElement;
    private tbody: HTMLTableSectionElement;

    private formattingSettings: VisualFormattingSettingsModel;
    private formattingSettingsService: FormattingSettingsService;
    private persistedState: PersistedState;
    private condFmtPanel: CondFmtPanel;
    private lastOptions: VisualUpdateOptions | null = null;

    // Transient filter state (not persisted)
    private searchQuery: string = "";
    private columnFilters: Map<number, string> = new Map();
    private columnRangeFilters: Map<number, { min: string; max: string }> = new Map();

    constructor(options: VisualConstructorOptions) {
        this.host = options.host;
        this.events = options.host.eventService;
        this.selectionManager = options.host.createSelectionManager();
        this.tooltipService = options.host.tooltipService;
        this.formattingSettingsService = new FormattingSettingsService();
        this.formattingSettings = new VisualFormattingSettingsModel();
        this.persistedState = new PersistedState(options.host);

        this.container = document.createElement("div");
        this.container.className = "it-container";
        options.element.appendChild(this.container);

        // Context menu on right-click (required for AppSource)
        this.container.addEventListener("contextmenu", (e: MouseEvent) => {
            e.preventDefault();
            this.selectionManager.showContextMenu(null, { x: e.clientX, y: e.clientY });
        });

        // Landing page — shown when no data is bound
        this.landingPage = document.createElement("div");
        this.landingPage.className = "it-landing-page";
        this.landingPage.setAttribute("aria-label", "Interactive Hierarchy Table — no data");
        const lpIcon = document.createElement("div");
        lpIcon.className = "it-landing-icon";
        lpIcon.textContent = "⊞";
        const lpTitle = document.createElement("div");
        lpTitle.className = "it-landing-title";
        lpTitle.textContent = "Interactive Hierarchy Table";
        const lpDesc = document.createElement("div");
        lpDesc.className = "it-landing-desc";
        lpDesc.textContent = "Add fields to Hierarchy, Standalone Column, or Values to get started.";
        this.landingPage.appendChild(lpIcon);
        this.landingPage.appendChild(lpTitle);
        this.landingPage.appendChild(lpDesc);
        this.container.appendChild(this.landingPage);

        // Search bar
        this.searchWrapper = document.createElement("div");
        this.searchWrapper.className = "it-search-wrapper";
        this.searchWrapper.style.display = "none";
        this.searchWrapper.setAttribute("role", "search");

        const searchIcon = document.createElement("span");
        searchIcon.className = "it-search-icon";
        searchIcon.setAttribute("aria-hidden", "true");
        searchIcon.textContent = "⌕";

        this.searchInput = document.createElement("input");
        this.searchInput.type = "search";
        this.searchInput.className = "it-search-input";
        this.searchInput.placeholder = "Search…";
        this.searchInput.setAttribute("aria-label", "Search table");
        this.searchInput.addEventListener("input", () => {
            this.searchQuery = this.searchInput.value;
            this.reRender();
        });

        this.searchWrapper.appendChild(searchIcon);
        this.searchWrapper.appendChild(this.searchInput);
        this.container.appendChild(this.searchWrapper);

        // Scrollable table wrapper
        this.tableWrapper = document.createElement("div");
        this.tableWrapper.className = "it-table-wrapper";
        this.tableWrapper.setAttribute("role", "region");
        this.tableWrapper.setAttribute("aria-label", "Interactive Hierarchy Table");
        this.container.appendChild(this.tableWrapper);

        this.table = document.createElement("table");
        this.table.className = "it-table";
        this.table.setAttribute("role", "grid");
        this.table.setAttribute("aria-label", "Data table");
        this.colgroup = document.createElement("colgroup");
        this.thead = document.createElement("thead");
        this.tbody = document.createElement("tbody");
        this.table.appendChild(this.colgroup);
        this.table.appendChild(this.thead);
        this.table.appendChild(this.tbody);
        this.tableWrapper.appendChild(this.table);

        // Conditional formatting panel (floats over top-right of container)
        this.condFmtPanel = new CondFmtPanel(this.container, (rules) => {
            this.persistedState.setCondFmtRules(rules);
            this.reRender();
        });
        this.condFmtPanel.setVisible(false); // hidden until edit mode confirmed
    }

    public update(options: VisualUpdateOptions) {
        this.events.renderingStarted(options);
        try {
            this.lastOptions = options;
            this.render(options);
            this.events.renderingFinished(options);
        } catch (error) {
            console.error("InteractiveTable render error:", error);
            this.events.renderingFailed(options, String(error));
        }
    }

    private render(options: VisualUpdateOptions): void {
        const dataView = options.dataViews?.[0];
        const tableData = dataView?.table;

        // High contrast
        const isHighContrast = options.type === powerbi.VisualUpdateType.All
            ? this.host.colorPalette.isHighContrast
            : (this.host.colorPalette as any).isHighContrast ?? false;
        this.applyHighContrast(isHighContrast);

        // Container sizing
        this.container.style.width = options.viewport.width + "px";
        this.container.style.height = options.viewport.height + "px";

        this.condFmtPanel.setVisible(true);

        // No data — show landing page
        if (!tableData?.rows?.length) {
            this.landingPage.style.display = "flex";
            this.searchWrapper.style.display = "none";
            this.tableWrapper.style.display = "none";
            return;
        }

        this.landingPage.style.display = "none";
        this.tableWrapper.style.display = "";

        const metaCols = dataView.metadata.columns;

        this.formattingSettings = this.formattingSettingsService.populateFormattingSettingsModel(
            VisualFormattingSettingsModel,
            dataView
        );
        this.formattingSettings.prepareColumnCards(metaCols, dataView);

        this.persistedState.load(dataView);

        // Sync panel with persisted rules + available columns
        const tableSettings = this.formattingSettings.tableSettings;
        const filterSettings = this.formattingSettings.filterSettings;
        const layout = resolveAllColumns(metaCols, this.formattingSettings.columnCards, this.persistedState.getColumnOrder());

        if (layout.hierarchyCols.length === 0 && layout.flatCols.length === 0 && layout.valueCols.length === 0) {
            this.landingPage.style.display = "flex";
            this.searchWrapper.style.display = "none";
            this.tableWrapper.style.display = "none";
            return;
        }

        const allCols = [...layout.hierarchyCols, ...layout.flatCols, ...layout.valueCols];
        this.condFmtPanel.setColumns(allCols);
        this.condFmtPanel.setRules(this.persistedState.getCondFmtRules());

        const defaultExpandLevel = tableSettings.defaultExpandLevel.value;

        // Search bar visibility
        this.searchWrapper.style.display = filterSettings.showSearch.value ? "flex" : "none";

        // Sticky header
        this.thead.style.position = tableSettings.stickyHeader.value ? "sticky" : "";
        this.thead.style.top = tableSettings.stickyHeader.value ? "0" : "";
        this.thead.style.zIndex = tableSettings.stickyHeader.value ? "10" : "";

        // Text search filters raw rows (searches all cell text)
        let rows = tableData.rows;
        const query = this.searchQuery.trim().toLowerCase();
        if (query) {
            rows = rows.filter(row =>
                row.some(cell => cell !== null && cell !== undefined
                    && String(cell).toLowerCase().includes(query))
            );
        }

        // Sort raw rows before building tree
        const sortState = this.persistedState.getSortState();
        if (sortState) {
            rows = [...rows].sort((a, b) => {
                const av = a[sortState.columnIndex];
                const bv = b[sortState.columnIndex];
                if (av === null || av === undefined) return 1;
                if (bv === null || bv === undefined) return -1;
                const cmp = av < bv ? -1 : av > bv ? 1 : 0;
                return sortState.direction === "asc" ? cmp : -cmp;
            });
        }

        // Build tree first, then filter by aggregated values so numeric/date
        // filters apply to the aggregated cell value (sum, avg, etc.), not raw rows
        let tree = buildTree(rows, layout.hierarchyCols, layout.flatCols, layout.valueCols);
        tree = filterTree(tree, this.columnFilters, this.columnRangeFilters);
        const condFmtRules = this.persistedState.getCondFmtRules();

        const meta = renderMatrix(
            this.tbody,
            tree,
            layout,
            tableSettings,
            condFmtRules,
            this.persistedState,
            defaultExpandLevel,
            this.tooltipService,
            () => this.reRender()
        );

        renderHeader(
            this.thead,
            this.colgroup,
            meta.layout,
            tableSettings,
            filterSettings,
            this.persistedState,
            tableData.rows,
            this.columnFilters,
            this.columnRangeFilters,
            () => this.reRender()
        );
    }

    private applyHighContrast(isHighContrast: boolean): void {
        if (isHighContrast) {
            const palette = this.host.colorPalette as any;
            this.container.style.setProperty("--it-hc-foreground", palette.foreground?.value ?? "ButtonText");
            this.container.style.setProperty("--it-hc-background", palette.background?.value ?? "ButtonFace");
            this.container.style.setProperty("--it-hc-selected", palette.foregroundSelected?.value ?? "Highlight");
            this.container.classList.add("it-high-contrast");
        } else {
            this.container.classList.remove("it-high-contrast");
        }
    }

    private reRender(): void {
        if (this.lastOptions) this.render(this.lastOptions);
    }

    public getFormattingModel(): powerbi.visuals.FormattingModel {
        const model = this.formattingSettingsService.buildFormattingModel(this.formattingSettings);

        // Fix uid collision: all column cards share name "columnSettings"
        // offset 2: tableSettings + filterSettings
        const colCardCount = this.formattingSettings.columnCards.length;
        if (colCardCount > 0) {
            for (let i = 0; i < colCardCount; i++) {
                const rawCard = model.cards[i + 2] as any;
                if (!rawCard) continue;
                const suffix = `-col${i}`;
                if (rawCard.uid) rawCard.uid = rawCard.uid + suffix;
                rawCard.groups?.forEach((group: any) => {
                    if (group.uid) group.uid = group.uid + suffix;
                    group.slices?.forEach((slice: any) => {
                        if (slice.uid) slice.uid = slice.uid + suffix;
                    });
                });
            }
        }

        return model;
    }
}
