"use strict";

import { formattingSettings } from "powerbi-visuals-utils-formattingmodel";
import powerbi from "powerbi-visuals-api";

import FormattingSettingsCard = formattingSettings.SimpleCard;
import FormattingSettingsSlice = formattingSettings.Slice;
import FormattingSettingsModel = formattingSettings.Model;

// ─── Table-level settings ─────────────────────────────────────────────────────

export class TableSettingsCard extends FormattingSettingsCard {
    defaultExpandLevel = new formattingSettings.NumUpDown({
        name: "defaultExpandLevel", displayName: "Default expand level", value: 0
    });
    bandedRows = new formattingSettings.ToggleSwitch({
        name: "bandedRows", displayName: "Banded rows", value: true
    });
    bandColor = new formattingSettings.ColorPicker({
        name: "bandColor", displayName: "Band color", value: { value: "#F5F5F5" }
    });
    stickyHeader = new formattingSettings.ToggleSwitch({
        name: "stickyHeader", displayName: "Sticky header", value: true
    });
    headerFontSize = new formattingSettings.NumUpDown({
        name: "headerFontSize", displayName: "Header font size", value: 12
    });
    headerFontColor = new formattingSettings.ColorPicker({
        name: "headerFontColor", displayName: "Header font color", value: { value: "#000000" }
    });
    headerFontBold = new formattingSettings.ToggleSwitch({
        name: "headerFontBold", displayName: "Header bold", value: true
    });
    headerBackground = new formattingSettings.ColorPicker({
        name: "headerBackground", displayName: "Header background", value: { value: "#E0E0E0" }
    });
    name: string = "tableSettings";
    displayName: string = "Table";
    slices: Array<FormattingSettingsSlice> = [
        this.defaultExpandLevel, this.bandedRows, this.bandColor,
        this.stickyHeader, this.headerFontSize, this.headerFontColor,
        this.headerFontBold, this.headerBackground
    ];
}

// ─── Filter / search settings card ───────────────────────────────────────────

export class FilterSettingsCard extends FormattingSettingsCard {
    showSearch = new formattingSettings.ToggleSwitch({
        name: "showSearch", displayName: "Show search bar", value: false
    });
    showColumnFilters = new formattingSettings.ToggleSwitch({
        name: "showColumnFilters", displayName: "Show column filters", value: false
    });

    name: string = "filterSettings";
    displayName: string = "Search & Filters";
    slices: Array<FormattingSettingsSlice> = [this.showSearch, this.showColumnFilters];
}

// ─── Shared font slices factory ───────────────────────────────────────────────

function makeFontSlices() {
    return {
        fontSize: new formattingSettings.NumUpDown({ name: "fontSize", displayName: "Font size", value: 12 }),
        fontColor: new formattingSettings.ColorPicker({ name: "fontColor", displayName: "Font color", value: { value: "#000000" } }),
        fontBold: new formattingSettings.ToggleSwitch({ name: "fontBold", displayName: "Bold", value: false }),
        fontItalic: new formattingSettings.ToggleSwitch({ name: "fontItalic", displayName: "Italic", value: false }),
        fontUnderline: new formattingSettings.ToggleSwitch({ name: "fontUnderline", displayName: "Underline", value: false }),
        alignment: new formattingSettings.ItemDropdown({
            name: "alignment", displayName: "Alignment",
            value: { value: "auto", displayName: "Auto" },
            items: [
                { value: "auto", displayName: "Auto" },
                { value: "left", displayName: "Left" },
                { value: "center", displayName: "Center" },
                { value: "right", displayName: "Right" }
            ]
        })
    };
}

function makeAggregationSlice() {
    return new formattingSettings.ItemDropdown({
        name: "aggregation", displayName: "Aggregation (when rolled up)",
        value: { value: "first", displayName: "First" },
        items: [
            { value: "first", displayName: "First" },
            { value: "last", displayName: "Last" },
            { value: "min", displayName: "Min" },
            { value: "max", displayName: "Max" },
            { value: "sum", displayName: "Sum" },
            { value: "avg", displayName: "Average" },
            { value: "count", displayName: "Count" }
        ]
    });
}

// ─── Hierarchy column card ────────────────────────────────────────────────────

export class HierarchyColumnCard extends FormattingSettingsCard {
    showColumn = new formattingSettings.ToggleSwitch({ name: "visible", displayName: "Visible", value: true });
    displayNameOverride = new formattingSettings.TextInput({ name: "displayName", displayName: "Display name", value: "", placeholder: "Leave blank to use field name" });
    columnWidth = new formattingSettings.NumUpDown({ name: "columnWidth", displayName: "Width (px, 0 = auto)", value: 0 });

    fontSize: formattingSettings.NumUpDown;
    fontColor: formattingSettings.ColorPicker;
    fontBold: formattingSettings.ToggleSwitch;
    fontItalic: formattingSettings.ToggleSwitch;
    fontUnderline: formattingSettings.ToggleSwitch;
    alignment: formattingSettings.ItemDropdown;

    name: string = "columnSettings";
    displayName: string = "Hierarchy Column";
    slices: Array<FormattingSettingsSlice> = [];

    constructor() {
        super();
        const font = makeFontSlices();
        this.fontSize = font.fontSize;
        this.fontColor = font.fontColor;
        this.fontBold = font.fontBold;
        this.fontItalic = font.fontItalic;
        this.fontUnderline = font.fontUnderline;
        this.alignment = font.alignment;
        this.slices = [
            this.showColumn, this.displayNameOverride, this.columnWidth,
            this.fontSize, this.fontColor, this.fontBold, this.fontItalic, this.fontUnderline, this.alignment
        ];
    }
}

// ─── Standalone Column card ───────────────────────────────────────────────────

export class FlatColumnCard extends FormattingSettingsCard {
    showColumn = new formattingSettings.ToggleSwitch({ name: "visible", displayName: "Visible", value: true });
    displayNameOverride = new formattingSettings.TextInput({ name: "displayName", displayName: "Display name", value: "", placeholder: "Leave blank to use field name" });
    columnWidth = new formattingSettings.NumUpDown({ name: "columnWidth", displayName: "Width (px, 0 = auto)", value: 0 });
    aggregation: formattingSettings.ItemDropdown;

    fontSize: formattingSettings.NumUpDown;
    fontColor: formattingSettings.ColorPicker;
    fontBold: formattingSettings.ToggleSwitch;
    fontItalic: formattingSettings.ToggleSwitch;
    fontUnderline: formattingSettings.ToggleSwitch;
    alignment: formattingSettings.ItemDropdown;

    name: string = "columnSettings";
    displayName: string = "Standalone Column";
    slices: Array<FormattingSettingsSlice> = [];

    constructor() {
        super();
        const font = makeFontSlices();
        this.fontSize = font.fontSize;
        this.fontColor = font.fontColor;
        this.fontBold = font.fontBold;
        this.fontItalic = font.fontItalic;
        this.fontUnderline = font.fontUnderline;
        this.alignment = font.alignment;
        this.aggregation = makeAggregationSlice();
        this.slices = [
            this.showColumn, this.displayNameOverride, this.columnWidth, this.aggregation,
            this.fontSize, this.fontColor, this.fontBold, this.fontItalic, this.fontUnderline, this.alignment
        ];
    }
}

// ─── Values column card ───────────────────────────────────────────────────────

export class ValueColumnCard extends FormattingSettingsCard {
    showColumn = new formattingSettings.ToggleSwitch({ name: "visible", displayName: "Visible", value: true });
    displayNameOverride = new formattingSettings.TextInput({ name: "displayName", displayName: "Display name", value: "", placeholder: "Leave blank to use field name" });
    columnWidth = new formattingSettings.NumUpDown({ name: "columnWidth", displayName: "Width (px, 0 = auto)", value: 0 });
    aggregation: formattingSettings.ItemDropdown;

    decimalPlaces = new formattingSettings.NumUpDown({ name: "decimalPlaces", displayName: "Decimal places", value: 2 });
    prefix = new formattingSettings.TextInput({ name: "prefix", displayName: "Prefix", value: "", placeholder: "e.g. $" });
    suffix = new formattingSettings.TextInput({ name: "suffix", displayName: "Suffix", value: "", placeholder: "e.g. %" });
    displayUnits = new formattingSettings.ItemDropdown({
        name: "displayUnits", displayName: "Display units",
        value: { value: "none", displayName: "None" },
        items: [
            { value: "none", displayName: "None" },
            { value: "thousands", displayName: "Thousands (K)" },
            { value: "millions", displayName: "Millions (M)" },
            { value: "billions", displayName: "Billions (B)" }
        ]
    });
    thousandsSeparator = new formattingSettings.ToggleSwitch({ name: "thousandsSeparator", displayName: "Thousands separator", value: true });
    isDataBar = new formattingSettings.ToggleSwitch({ name: "isDataBar", displayName: "Data bar", value: false });
    barColor = new formattingSettings.ColorPicker({ name: "barColor", displayName: "Bar color", value: { value: "#4472C4" } });

    fontSize: formattingSettings.NumUpDown;
    fontColor: formattingSettings.ColorPicker;
    fontBold: formattingSettings.ToggleSwitch;
    fontItalic: formattingSettings.ToggleSwitch;
    fontUnderline: formattingSettings.ToggleSwitch;
    alignment: formattingSettings.ItemDropdown;

    name: string = "columnSettings";
    displayName: string = "Value Column";
    slices: Array<FormattingSettingsSlice> = [];

    constructor() {
        super();
        const font = makeFontSlices();
        this.fontSize = font.fontSize;
        this.fontColor = font.fontColor;
        this.fontBold = font.fontBold;
        this.fontItalic = font.fontItalic;
        this.fontUnderline = font.fontUnderline;
        this.alignment = font.alignment;
        this.aggregation = makeAggregationSlice();
        this.aggregation.value = { value: "sum", displayName: "Sum" };
        this.slices = [
            this.showColumn, this.displayNameOverride, this.columnWidth, this.aggregation,
            this.decimalPlaces, this.prefix, this.suffix, this.displayUnits, this.thousandsSeparator,
            this.isDataBar, this.barColor,
            this.fontSize, this.fontColor, this.fontBold, this.fontItalic, this.fontUnderline, this.alignment
        ];
    }
}

// ─── Union type for all column cards ─────────────────────────────────────────

export type AnyColumnCard = HierarchyColumnCard | FlatColumnCard | ValueColumnCard;

// ─── Root model ──────────────────────────────────────────────────────────────

export class VisualFormattingSettingsModel extends FormattingSettingsModel {
    tableSettings = new TableSettingsCard();
    filterSettings = new FilterSettingsCard();
    columnCards: AnyColumnCard[] = [];

    cards: formattingSettings.Cards[] = [
        this.tableSettings, this.filterSettings
    ];

    prepareColumnCards(metaCols: powerbi.DataViewMetadataColumn[], dataView?: powerbi.DataView): void {
        this.columnCards = metaCols.map((col, i) => {
            const roles = col.roles ?? {};
            let card: AnyColumnCard;

            if (roles["rows"]) {
                card = new HierarchyColumnCard();
                card.displayName = "Hierarchy: " + col.displayName;
            } else if (roles["columns"]) {
                card = new FlatColumnCard();
                card.displayName = "Standalone Column: " + col.displayName;
            } else {
                card = new ValueColumnCard();
                card.displayName = "Value: " + col.displayName;
            }

            if (dataView && col.queryName) {
                const saved = getSavedColumnProps(dataView, col.queryName);
                if (saved) applyColumnProps(card, saved);
            }

            const selector = { metadata: col.queryName };
            card.slices.forEach(slice => { (slice as any).selector = selector; });
            (card as any).selector = selector;
            return card;
        });

        this.cards = [this.tableSettings, this.filterSettings, ...this.columnCards];
    }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getSavedColumnProps(dataView: powerbi.DataView, queryName: string): Record<string, powerbi.DataViewPropertyValue> | null {
    const col = dataView.metadata.columns.find(c => c.queryName === queryName);
    if (!col?.objects?.["columnSettings"]) return null;
    return col.objects["columnSettings"] as Record<string, powerbi.DataViewPropertyValue>;
}

function applyColumnProps(card: AnyColumnCard, props: Record<string, powerbi.DataViewPropertyValue>): void {
    const set = (slice: { value: any }, key: string, transform?: (v: any) => any) => {
        if (props[key] !== undefined && props[key] !== null) {
            slice.value = transform ? transform(props[key]) : props[key];
        }
    };

    const setEnum = (slice: formattingSettings.ItemDropdown, key: string) => {
        if (props[key] !== undefined && props[key] !== null) {
            const val = String(props[key]);
            const match = slice.items.find(item => String(item.value) === val);
            if (match) slice.value = match;
        }
    };

    set(card.showColumn, "visible");
    set(card.displayNameOverride, "displayName", String);
    set(card.columnWidth, "columnWidth", Number);
    set(card.fontSize, "fontSize", Number);
    set(card.fontColor, "fontColor", colorFill);
    set(card.fontBold, "fontBold");
    set(card.fontItalic, "fontItalic");
    set(card.fontUnderline, "fontUnderline");
    setEnum(card.alignment, "alignment");

    if (card instanceof FlatColumnCard || card instanceof ValueColumnCard) {
        setEnum(card.aggregation, "aggregation");
    }

    if (card instanceof ValueColumnCard) {
        set(card.decimalPlaces, "decimalPlaces", Number);
        set(card.prefix, "prefix", String);
        set(card.suffix, "suffix", String);
        setEnum(card.displayUnits, "displayUnits");
        set(card.thousandsSeparator, "thousandsSeparator");
        set(card.isDataBar, "isDataBar");
        set(card.barColor, "barColor", colorFill);
    }
}

export function colorFill(v: any): powerbi.ThemeColorData {
    if (typeof v === "object" && v !== null) {
        if (v.solid?.color) return { value: v.solid.color };
        if (v.value) return v;
    }
    return { value: String(v) };
}
