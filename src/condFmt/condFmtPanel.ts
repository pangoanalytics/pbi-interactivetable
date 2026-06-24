"use strict";

import { CondFmtRule, CONDITIONS, ICONS, MAX_RULES, makeEmptyRule } from "./condFmtRules";
import { ResolvedColumn } from "../utils/columnUtils";

type OnChange = (rules: CondFmtRule[]) => void;

export class CondFmtPanel {
    private panel: HTMLElement;
    private btn: HTMLElement;
    private ruleList: HTMLElement;
    private rules: CondFmtRule[] = [];
    private allCols: ResolvedColumn[] = [];
    private onChange: OnChange;
    private isOpen = false;

    constructor(container: HTMLElement, onChange: OnChange) {
        this.onChange = onChange;

        // ── Gear button ───────────────────────────────────────────────────────
        this.btn = document.createElement("button");
        this.btn.className = "it-cfpanel-btn";
        this.btn.title = "Conditional Formatting Rules";
        this.btn.setAttribute("aria-label", "Open conditional formatting rules");
        this.btn.textContent = "⚙";
        this.btn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.toggle();
        });
        container.appendChild(this.btn);

        // ── Floating panel ────────────────────────────────────────────────────
        this.panel = document.createElement("div");
        this.panel.className = "it-cfpanel";
        this.panel.style.display = "none";
        this.panel.setAttribute("role", "dialog");
        this.panel.setAttribute("aria-label", "Conditional Formatting Rules");

        const header = document.createElement("div");
        header.className = "it-cfpanel-header";

        const title = document.createElement("span");
        title.className = "it-cfpanel-title";
        title.textContent = "Conditional Formatting";

        const closeBtn = document.createElement("button");
        closeBtn.className = "it-cfpanel-close";
        closeBtn.textContent = "✕";
        closeBtn.title = "Close";
        closeBtn.setAttribute("aria-label", "Close panel");
        closeBtn.addEventListener("click", () => this.close());

        header.appendChild(title);
        header.appendChild(closeBtn);
        this.panel.appendChild(header);

        this.ruleList = document.createElement("div");
        this.ruleList.className = "it-cfpanel-rules";
        this.panel.appendChild(this.ruleList);

        const footer = document.createElement("div");
        footer.className = "it-cfpanel-footer";

        const addBtn = document.createElement("button");
        addBtn.className = "it-cfpanel-add";
        addBtn.textContent = "+ Add Rule";
        addBtn.addEventListener("click", () => {
            if (this.rules.length >= MAX_RULES) return;
            this.rules.push(makeEmptyRule());
            this.renderRules();
            this.emit();
        });
        footer.appendChild(addBtn);
        this.panel.appendChild(footer);

        container.appendChild(this.panel);

        // Close panel on outside click
        document.addEventListener("click", (e) => {
            if (this.isOpen && !this.panel.contains(e.target as Node) && e.target !== this.btn) {
                this.close();
            }
        });
    }

    setRules(rules: CondFmtRule[]): void {
        // Don't overwrite buffered edits while the panel is open
        if (!this.isOpen) {
            this.rules = rules.map(r => ({ ...r }));
        }
    }

    setColumns(allCols: ResolvedColumn[]): void {
        this.allCols = allCols;
    }

    setVisible(visible: boolean): void {
        this.btn.style.display = visible ? "" : "none";
        if (!visible) this.close();
    }

    getRules(): CondFmtRule[] {
        return this.rules.map(r => ({ ...r }));
    }

    private toggle(): void {
        if (this.isOpen) {
            this.close();
        } else {
            this.open();
        }
    }

    private open(): void {
        this.renderRules();
        this.panel.style.display = "flex";
        this.isOpen = true;
        this.btn.classList.add("it-cfpanel-btn--active");
    }

    private close(): void {
        this.panel.style.display = "none";
        this.isOpen = false;
        this.btn.classList.remove("it-cfpanel-btn--active");
    }

    private emit(): void {
        this.onChange(this.rules.map(r => ({ ...r })));
    }

    private renderRules(): void {
        while (this.ruleList.firstChild) this.ruleList.removeChild(this.ruleList.firstChild);

        if (this.rules.length === 0) {
            const empty = document.createElement("div");
            empty.className = "it-cfpanel-empty";
            empty.textContent = "No rules yet. Click “+ Add Rule” to start.";
            this.ruleList.appendChild(empty);
            return;
        }

        this.rules.forEach((rule, idx) => {
            this.ruleList.appendChild(this.buildRuleRow(rule, idx));
        });
    }

    private buildRuleRow(rule: CondFmtRule, idx: number): HTMLElement {
        const wrap = document.createElement("div");
        wrap.className = "it-cfrule" + (rule.enabled ? "" : " it-cfrule--disabled");

        // ── Row header: toggle + name + expand + delete ───────────────────────
        const ruleHeader = document.createElement("div");
        ruleHeader.className = "it-cfrule-header";

        const toggleChk = document.createElement("input");
        toggleChk.type = "checkbox";
        toggleChk.className = "it-cfrule-toggle";
        toggleChk.checked = rule.enabled;
        toggleChk.title = "Enable rule";
        toggleChk.addEventListener("change", () => {
            rule.enabled = toggleChk.checked;
            wrap.className = "it-cfrule" + (rule.enabled ? "" : " it-cfrule--disabled");
            this.emit();
        });

        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.className = "it-cfrule-name";
        nameInput.placeholder = `Rule ${idx + 1}`;
        nameInput.value = rule.ruleName;
        nameInput.addEventListener("input", () => { rule.ruleName = nameInput.value; });

        const expandBtn = document.createElement("button");
        expandBtn.className = "it-cfrule-expand";
        expandBtn.textContent = "▾";
        expandBtn.title = "Expand / collapse";

        const delBtn = document.createElement("button");
        delBtn.className = "it-cfrule-delete";
        delBtn.textContent = "✕";
        delBtn.title = "Delete rule";
        delBtn.addEventListener("click", () => {
            this.rules.splice(idx, 1);
            this.renderRules();
            this.emit();
        });

        ruleHeader.appendChild(toggleChk);
        ruleHeader.appendChild(nameInput);
        ruleHeader.appendChild(expandBtn);
        ruleHeader.appendChild(delBtn);
        wrap.appendChild(ruleHeader);

        // ── Rule body (collapsible) ────────────────────────────────────────────
        const body = document.createElement("div");
        body.className = "it-cfrule-body";

        // Target column
        this.appendField(body, "Target column", this.buildColSelect(rule));

        // Condition
        this.appendField(body, "Condition", this.buildSelect(rule, "condition", CONDITIONS.map(c => ({ value: c.value, label: c.label }))));

        // Compare value
        const condValInput = document.createElement("input");
        condValInput.type = "text";
        condValInput.className = "it-cfrule-input";
        condValInput.placeholder = "Compare value";
        condValInput.value = rule.conditionValue;
        condValInput.addEventListener("input", () => { rule.conditionValue = condValInput.value; });
        this.appendField(body, "Value", condValInput);

        // Apply to
        this.appendField(body, "Apply to", this.buildSelect(rule, "applyTo", [
            { value: "cell", label: "Cell only" },
            { value: "row",  label: "Entire row" }
        ]));

        // Style row: font color + bg color + bold + italic
        const styleRow = document.createElement("div");
        styleRow.className = "it-cfrule-style-row";

        const fcWrap = this.buildColorField("Font color", rule.fontColor, (v) => { rule.fontColor = v; });
        const bgWrap = this.buildColorField("Background", rule.backgroundColor, (v) => { rule.backgroundColor = v; });
        const boldChk = this.buildCheckField("Bold", rule.fontBold, (v) => { rule.fontBold = v; });
        const italicChk = this.buildCheckField("Italic", rule.fontItalic, (v) => { rule.fontItalic = v; });

        styleRow.appendChild(fcWrap);
        styleRow.appendChild(bgWrap);
        styleRow.appendChild(boldChk);
        styleRow.appendChild(italicChk);
        body.appendChild(styleRow);

        // Icon
        this.appendField(body, "Icon", this.buildSelect(rule, "icon", ICONS.map(ic => ({ value: ic.value, label: ic.label }))));

        // Image URL
        const imgInput = document.createElement("input");
        imgInput.type = "url";
        imgInput.className = "it-cfrule-input";
        imgInput.placeholder = "https://... image URL (overrides icon)";
        imgInput.value = rule.imageUrl;
        imgInput.addEventListener("input", () => { rule.imageUrl = imgInput.value.trim(); });
        this.appendField(body, "Image URL", imgInput);

        // Apply button
        const applyBtn = document.createElement("button");
        applyBtn.className = "it-cfrule-apply";
        applyBtn.textContent = "Apply";
        applyBtn.addEventListener("click", () => {
            applyBtn.textContent = "✓ Applied";
            applyBtn.classList.add("it-cfrule-apply--done");
            setTimeout(() => {
                applyBtn.textContent = "Apply";
                applyBtn.classList.remove("it-cfrule-apply--done");
            }, 1500);
            this.emit();
        });
        body.appendChild(applyBtn);

        wrap.appendChild(body);

        // Expand/collapse toggle
        let expanded = true;
        expandBtn.addEventListener("click", () => {
            expanded = !expanded;
            body.style.display = expanded ? "" : "none";
            expandBtn.textContent = expanded ? "▾" : "▸";
        });

        return wrap;
    }

    private buildColSelect(rule: CondFmtRule): HTMLSelectElement {
        const sel = document.createElement("select");
        sel.className = "it-cfrule-select";

        const optNone = document.createElement("option");
        optNone.value = "";
        optNone.textContent = "— select column —";
        sel.appendChild(optNone);

        for (const col of this.allCols) {
            const opt = document.createElement("option");
            opt.value = col.displayName;
            opt.textContent = col.displayName;
            if (rule.targetColumn === col.displayName) opt.selected = true;
            sel.appendChild(opt);
        }

        sel.addEventListener("change", () => { rule.targetColumn = sel.value; });
        return sel;
    }

    private buildSelect(rule: CondFmtRule, field: keyof CondFmtRule, options: { value: string; label: string }[]): HTMLSelectElement {
        const sel = document.createElement("select");
        sel.className = "it-cfrule-select";
        for (const opt of options) {
            const el = document.createElement("option");
            el.value = opt.value;
            el.textContent = opt.label;
            if (String(rule[field]) === opt.value) el.selected = true;
            sel.appendChild(el);
        }
        sel.addEventListener("change", () => { (rule as any)[field] = sel.value; });
        return sel;
    }

    private buildColorField(label: string, value: string, onSet: (v: string) => void): HTMLElement {
        const wrap = document.createElement("label");
        wrap.className = "it-cfrule-color-field";

        const lbl = document.createElement("span");
        lbl.textContent = label;

        const input = document.createElement("input");
        input.type = "color";
        input.className = "it-cfrule-color";
        input.value = value || "#ffffff";
        input.title = label;

        const clearBtn = document.createElement("button");
        clearBtn.className = "it-cfrule-color-clear";
        clearBtn.textContent = "✕";
        clearBtn.title = "Clear " + label.toLowerCase();
        clearBtn.addEventListener("click", (e) => {
            e.preventDefault();
            input.value = "#ffffff";
            onSet("");
        });

        input.addEventListener("change", () => onSet(input.value));

        wrap.appendChild(lbl);
        wrap.appendChild(input);
        wrap.appendChild(clearBtn);
        return wrap;
    }

    private buildCheckField(label: string, value: boolean, onSet: (v: boolean) => void): HTMLElement {
        const wrap = document.createElement("label");
        wrap.className = "it-cfrule-check-field";

        const chk = document.createElement("input");
        chk.type = "checkbox";
        chk.checked = value;
        chk.addEventListener("change", () => onSet(chk.checked));

        const lbl = document.createElement("span");
        lbl.textContent = label;

        wrap.appendChild(chk);
        wrap.appendChild(lbl);
        return wrap;
    }

    private appendField(parent: HTMLElement, label: string, control: HTMLElement): void {
        const row = document.createElement("div");
        row.className = "it-cfrule-field";

        const lbl = document.createElement("label");
        lbl.className = "it-cfrule-label";
        lbl.textContent = label;

        row.appendChild(lbl);
        row.appendChild(control);
        parent.appendChild(row);
    }
}
