"use strict";

import { ResolvedColumn, ColumnLayout, formatValue } from "../utils/columnUtils";
import { PersistedState } from "../state/persistedState";
import { TableSettingsCard, FilterSettingsCard } from "../settings";

// Single shared popup — only one filter open at a time
let activePopup: HTMLElement | null = null;
let activeCloseHandler: ((ev: MouseEvent) => void) | null = null;

function closeActivePopup(): void {
    if (activePopup) {
        activePopup.remove();
        activePopup = null;
    }
    if (activeCloseHandler) {
        document.removeEventListener("click", activeCloseHandler, true);
        activeCloseHandler = null;
    }
}

export function renderHeader(
    thead: HTMLTableSectionElement,
    colgroup: HTMLElement,
    layout: ColumnLayout,
    tableSettings: TableSettingsCard,
    filterSettings: FilterSettingsCard,
    persistedState: PersistedState,
    allRows: powerbi.DataViewTableRow[],
    columnFilters: Map<number, string>,
    columnRangeFilters: Map<number, { min: string; max: string }>,
    onChange: () => void
): void {
    while (thead.firstChild) thead.removeChild(thead.firstChild);
    while (colgroup.firstChild) colgroup.removeChild(colgroup.firstChild);

    const showFilters = filterSettings.showColumnFilters.value;
    const sortState = persistedState.getSortState();
    const allDisplayCols: ResolvedColumn[] = [...layout.flatCols, ...layout.valueCols];
    const hasHierarchy = layout.hierarchyCols.length > 0;

    // ── Colgroup ─────────────────────────────────────────────────────────────
    const addCol = (widthPx?: number) => {
        const col = document.createElement("col");
        if (widthPx && widthPx > 0) col.style.width = widthPx + "px";
        colgroup.appendChild(col);
        return col;
    };

    if (hasHierarchy) {
        addCol(32);
        addCol();
    }

    const colEls: HTMLElement[] = [];
    for (const col of allDisplayCols) {
        const fixedW = col.columnWidth > 0 ? col.columnWidth : null;
        const savedW = fixedW ?? persistedState.getColumnWidth(col.source.queryName ?? "") ?? undefined;
        colEls.push(addCol(savedW));
    }

    // ── Header row ───────────────────────────────────────────────────────────
    const trHead = document.createElement("tr");
    trHead.className = "it-thead-row";

    // Track drag state (shared across hierarchy chips + flat/value headers)
    let dragSrcQueryName: string | null = null;

    // ── Hierarchy header: one draggable chip per level ────────────────────────
    if (hasHierarchy) {
        const thExp = document.createElement("th");
        thExp.className = "it-th it-th-expander";
        applyHeaderStyle(thExp, tableSettings);
        trHead.appendChild(thExp);

        const thHier = document.createElement("th");
        thHier.className = "it-th it-th-hierarchy";
        applyHeaderStyle(thHier, tableSettings);

        const chipWrap = document.createElement("div");
        chipWrap.className = "it-th-hier-chips";

        layout.hierarchyCols.forEach((hCol) => {
            const chip = document.createElement("span");
            chip.className = "it-th-hier-chip";
            chip.textContent = hCol.displayName;
            chip.draggable = true;
            chip.title = "Drag to reorder hierarchy level";

            chip.addEventListener("dragstart", (e: DragEvent) => {
                dragSrcQueryName = hCol.source.queryName ?? "";
                chip.classList.add("it-th-dragging");
                if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
            });
            chip.addEventListener("dragend", () => {
                chip.classList.remove("it-th-dragging");
                chipWrap.querySelectorAll(".it-th-hier-chip").forEach(c => c.classList.remove("it-th-dragover"));
            });
            chip.addEventListener("dragover", (e: DragEvent) => {
                e.preventDefault();
                if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
                chipWrap.querySelectorAll(".it-th-hier-chip").forEach(c => c.classList.remove("it-th-dragover"));
                if ((hCol.source.queryName ?? "") !== dragSrcQueryName) chip.classList.add("it-th-dragover");
            });
            chip.addEventListener("dragleave", () => chip.classList.remove("it-th-dragover"));
            chip.addEventListener("drop", (e: DragEvent) => {
                e.preventDefault();
                chip.classList.remove("it-th-dragover");
                const srcQn = dragSrcQueryName;
                const dstQn = hCol.source.queryName ?? "";
                if (!srcQn || srcQn === dstQn) return;

                // Rebuild full order: all cols in current display order, reorder within hierarchy
                const allCols = [...layout.hierarchyCols, ...layout.flatCols, ...layout.valueCols];
                const currentOrder = allCols.map(c => c.source.queryName ?? "");
                const srcIdx = currentOrder.indexOf(srcQn);
                const dstIdx = currentOrder.indexOf(dstQn);
                if (srcIdx === -1 || dstIdx === -1) return;
                currentOrder.splice(srcIdx, 1);
                currentOrder.splice(dstIdx, 0, srcQn);
                persistedState.setColumnOrder(currentOrder);
                onChange();
            });

            chipWrap.appendChild(chip);
        });

        thHier.appendChild(chipWrap);
        trHead.appendChild(thHier);
    }

    allDisplayCols.forEach((col, i) => {
        const isNumeric = col.source.type?.numeric === true;
        const isDate = col.source.type?.dateTime === true || (col.source.type as any)?.date === true;
        const th = buildHeaderCell(
            col.displayName, "it-th-value", col,
            showFilters, isNumeric ? "numeric" : isDate ? "date" : "string",
            allRows,
            columnFilters, columnRangeFilters, allRows,
            sortState, tableSettings, persistedState, colEls[i], colEls, onChange
        );

        // ── Drag-to-reorder ───────────────────────────────────────────────────
        th.draggable = true;
        th.style.cursor = "grab";

        th.addEventListener("dragstart", (e: DragEvent) => {
            dragSrcQueryName = col.source.queryName ?? "";
            th.classList.add("it-th-dragging");
            if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
        });

        th.addEventListener("dragend", () => {
            th.classList.remove("it-th-dragging");
            trHead.querySelectorAll("th").forEach(h => h.classList.remove("it-th-dragover"));
        });

        th.addEventListener("dragover", (e: DragEvent) => {
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
            trHead.querySelectorAll("th").forEach(h => h.classList.remove("it-th-dragover"));
            if (col.source.queryName !== dragSrcQueryName) th.classList.add("it-th-dragover");
        });

        th.addEventListener("dragleave", () => {
            th.classList.remove("it-th-dragover");
        });

        th.addEventListener("drop", (e: DragEvent) => {
            e.preventDefault();
            th.classList.remove("it-th-dragover");
            const srcQn = dragSrcQueryName;
            const dstQn = col.source.queryName ?? "";
            if (!srcQn || srcQn === dstQn) return;

            const allCols = [...layout.hierarchyCols, ...layout.flatCols, ...layout.valueCols];
            const currentOrder = allCols.map(c => c.source.queryName ?? "");
            const srcIdx = currentOrder.indexOf(srcQn);
            const dstIdx = currentOrder.indexOf(dstQn);
            if (srcIdx === -1 || dstIdx === -1) return;

            currentOrder.splice(srcIdx, 1);
            currentOrder.splice(dstIdx, 0, srcQn);

            persistedState.setColumnOrder(currentOrder);
            onChange();
        });

        trHead.appendChild(th);
    });

    thead.appendChild(trHead);
}

function buildHeaderCell(
    label: string,
    className: string,
    col: ResolvedColumn | null,
    showFilterIcon: boolean,
    filterType: "numeric" | "date" | "string" | null,
    filterRows: powerbi.DataViewTableRow[] | null,
    columnFilters: Map<number, string>,
    columnRangeFilters: Map<number, { min: string; max: string }>,
    allRows: powerbi.DataViewTableRow[],
    sortState: { columnIndex: number; direction: "asc" | "desc" } | null,
    tableSettings: TableSettingsCard,
    persistedState: PersistedState,
    colEl: HTMLElement | null,
    allColEls: HTMLElement[] | null,
    onChange: () => void
): HTMLTableCellElement {
    const th = document.createElement("th");
    th.className = "it-th " + className;
    th.style.position = "relative";
    applyHeaderStyle(th, tableSettings);

    const sortDir = col && sortState?.columnIndex === col.tableIndex ? sortState.direction : null;

    // ── Label + sort arrow ────────────────────────────────────────────────────
    const labelEl = document.createElement("span");
    labelEl.className = "it-th-label";
    labelEl.textContent = label;

    if (sortDir) {
        const arrow = document.createElement("span");
        arrow.className = "it-sort-arrow";
        arrow.textContent = sortDir === "asc" ? " ▲" : " ▼";
        labelEl.appendChild(arrow);
    }

    if (col) {
        labelEl.style.cursor = "pointer";
        labelEl.style.userSelect = "none";
        labelEl.addEventListener("click", () => {
            const cur = persistedState.getSortState();
            const newDir: "asc" | "desc" =
                cur?.columnIndex === col.tableIndex && cur.direction === "asc" ? "desc" : "asc";
            persistedState.setSortState({ columnIndex: col.tableIndex, direction: newDir });
            onChange();
        });
    }

    th.appendChild(labelEl);

    // ── Filter icon ───────────────────────────────────────────────────────────
    if (showFilterIcon && col && filterType) {
        const hasActive = filterType === "string"
            ? (columnFilters.get(col.tableIndex) ?? "") !== ""
            : (() => {
                const r = columnRangeFilters.get(col.tableIndex);
                return !!r && (r.min !== "" || r.max !== "");
            })();

        const filterBtn = document.createElement("button");
        filterBtn.className = "it-filter-btn" + (hasActive ? " it-filter-btn--active" : "");
        filterBtn.title = "Filter " + label;
        filterBtn.setAttribute("aria-label", "Filter " + label);
        filterBtn.textContent = "⊤";

        filterBtn.addEventListener("click", (e: MouseEvent) => {
            e.stopPropagation();

            // If this button's popup is already open, close it and return
            if (activePopup && activePopup.dataset.colIndex === String(col.tableIndex)) {
                closeActivePopup();
                return;
            }

            closeActivePopup();

            const popup = buildFilterPopup(
                col, filterType, filterRows ?? allRows,
                columnFilters, columnRangeFilters, onChange,
                () => {
                    // Refresh filter icon active state without full re-render
                    const nowActive = filterType === "string"
                        ? (columnFilters.get(col.tableIndex) ?? "") !== ""
                        : (() => {
                            const r = columnRangeFilters.get(col.tableIndex);
                            return !!r && (r.min !== "" || r.max !== "");
                        })();
                    filterBtn.className = "it-filter-btn" + (nowActive ? " it-filter-btn--active" : "");
                }
            );
            popup.dataset.colIndex = String(col.tableIndex);

            // Position popup below the filter button
            document.body.appendChild(popup);
            activePopup = popup;

            const rect = filterBtn.getBoundingClientRect();
            const popupW = 220;
            let left = rect.left + window.scrollX;
            // Keep popup inside viewport
            if (left + popupW > window.innerWidth) left = window.innerWidth - popupW - 8;
            popup.style.left = left + "px";
            popup.style.top = (rect.bottom + window.scrollY + 4) + "px";

            // Close on outside click (capture phase so it fires before other handlers)
            const handler = (ev: MouseEvent) => {
                if (!popup.contains(ev.target as Node) && ev.target !== filterBtn) {
                    closeActivePopup();
                }
            };
            activeCloseHandler = handler;
            // Delay so this very click event doesn't immediately close it
            setTimeout(() => document.addEventListener("click", handler, true), 0);
        });

        th.appendChild(filterBtn);
    }

    // ── Resize handle ─────────────────────────────────────────────────────────
    if (col && colEl) {
        const handle = document.createElement("div");
        handle.className = "it-resize-handle";
        let startX = 0, startW = 0;

        handle.addEventListener("mousedown", (e: MouseEvent) => {
            e.preventDefault();
            e.stopPropagation();
            startX = e.clientX;
            startW = (colEl as HTMLElement).offsetWidth || th.offsetWidth || 100;

            const onMove = (ev: MouseEvent) => {
                const newW = Math.max(40, startW + ev.clientX - startX);
                colEl.style.width = newW + "px";
            };
            const onUp = (ev: MouseEvent) => {
                const newW = Math.max(40, startW + ev.clientX - startX);
                colEl.style.width = newW + "px";
                persistedState.setColumnWidth(col.source.queryName ?? "", newW);
                document.removeEventListener("mousemove", onMove);
                document.removeEventListener("mouseup", onUp);
            };
            document.addEventListener("mousemove", onMove);
            document.addEventListener("mouseup", onUp);
        });
        th.appendChild(handle);
    }

    return th;
}

function buildFilterPopup(
    col: ResolvedColumn,
    filterType: "numeric" | "date" | "string",
    allRows: powerbi.DataViewTableRow[],
    columnFilters: Map<number, string>,
    columnRangeFilters: Map<number, { min: string; max: string }>,
    onChange: () => void,
    onIconRefresh: () => void
): HTMLElement {
    const popup = document.createElement("div");
    popup.className = "it-filter-popup";

    const header = document.createElement("div");
    header.className = "it-filter-popup-header";

    const title = document.createElement("span");
    title.className = "it-filter-popup-title";
    title.textContent = col.displayName;
    header.appendChild(title);

    const clearBtn = document.createElement("button");
    clearBtn.className = "it-filter-popup-clear";
    clearBtn.textContent = "Clear";
    clearBtn.addEventListener("click", () => {
        columnFilters.delete(col.tableIndex);
        columnRangeFilters.delete(col.tableIndex);
        onChange();
        onIconRefresh();
        closeActivePopup();
    });
    header.appendChild(clearBtn);
    popup.appendChild(header);

    const body = document.createElement("div");
    body.className = "it-filter-popup-body";

    if (filterType === "string") {
        const uniqueVals = Array.from(new Set(
            allRows
                .map(r => r[col.tableIndex])
                .filter(v => v !== null && v !== undefined)
                .map(v => formatValue(v, col))
        )).sort();

        const current = columnFilters.get(col.tableIndex) ?? "";

        // Search box for long lists
        const search = document.createElement("input");
        search.type = "text";
        search.className = "it-filter-popup-search";
        search.placeholder = "Search values…";
        body.appendChild(search);

        const list = document.createElement("div");
        list.className = "it-filter-popup-list";

        const renderList = (filter: string) => {
            while (list.firstChild) list.removeChild(list.firstChild);
            const filtered = filter ? uniqueVals.filter(v => v.toLowerCase().includes(filter.toLowerCase())) : uniqueVals;

            // "All" option
            const allItem = document.createElement("label");
            allItem.className = "it-filter-popup-item" + (current === "" ? " it-filter-popup-item--selected" : "");
            const allRad = document.createElement("input");
            allRad.type = "radio";
            allRad.name = "flt-" + col.tableIndex;
            allRad.value = "";
            allRad.checked = current === "";
            allRad.addEventListener("change", () => {
                columnFilters.delete(col.tableIndex);
                onChange();
                onIconRefresh();
                closeActivePopup();
            });
            allItem.appendChild(allRad);
            const allTxt = document.createElement("span");
            allTxt.textContent = "(All)";
            allItem.appendChild(allTxt);
            list.appendChild(allItem);

            for (const val of filtered) {
                const item = document.createElement("label");
                item.className = "it-filter-popup-item" + (current === val ? " it-filter-popup-item--selected" : "");
                const rad = document.createElement("input");
                rad.type = "radio";
                rad.name = "flt-" + col.tableIndex;
                rad.value = val;
                rad.checked = current === val;
                rad.addEventListener("change", () => {
                    columnFilters.set(col.tableIndex, val);
                    onChange();
                    onIconRefresh();
                    closeActivePopup();
                });
                item.appendChild(rad);
                const txt = document.createElement("span");
                txt.textContent = val;
                item.appendChild(txt);
                list.appendChild(item);
            }
        };

        renderList("");
        search.addEventListener("input", () => renderList(search.value));
        body.appendChild(list);

    } else {
        // Numeric or date range
        const isDate = filterType === "date";
        const current = columnRangeFilters.get(col.tableIndex) ?? { min: "", max: "" };

        const makeRow = (lbl: string, placeholder: string, initVal: string, onSet: (v: string) => void) => {
            const row = document.createElement("div");
            row.className = "it-filter-popup-range-row";
            const label = document.createElement("label");
            label.className = "it-filter-popup-range-label";
            label.textContent = lbl;
            const input = document.createElement("input");
            input.type = isDate ? "date" : "number";
            input.className = "it-filter-popup-range-input";
            input.placeholder = placeholder;
            input.value = initVal;
            input.addEventListener("change", () => {
                onSet(input.value.trim());
                const r = columnRangeFilters.get(col.tableIndex) ?? { min: "", max: "" };
                if (r.min === "" && r.max === "") columnRangeFilters.delete(col.tableIndex);
                onChange();
                onIconRefresh();
            });
            row.appendChild(label);
            row.appendChild(input);
            return row;
        };

        body.appendChild(makeRow(isDate ? "From" : "Min", isDate ? "from date" : "minimum", current.min, (v) => {
            const r = columnRangeFilters.get(col.tableIndex) ?? { min: "", max: "" };
            r.min = v;
            columnRangeFilters.set(col.tableIndex, r);
        }));
        body.appendChild(makeRow(isDate ? "To" : "Max", isDate ? "to date" : "maximum", current.max, (v) => {
            const r = columnRangeFilters.get(col.tableIndex) ?? { min: "", max: "" };
            r.max = v;
            columnRangeFilters.set(col.tableIndex, r);
        }));
    }

    popup.appendChild(body);
    return popup;
}

function applyHeaderStyle(th: HTMLElement, s: TableSettingsCard): void {
    th.style.fontSize = s.headerFontSize.value + "px";
    th.style.color = s.headerFontColor.value?.value ?? "#000000";
    th.style.fontWeight = s.headerFontBold.value ? "bold" : "normal";
    th.style.backgroundColor = s.headerBackground.value?.value ?? "#E0E0E0";
}
