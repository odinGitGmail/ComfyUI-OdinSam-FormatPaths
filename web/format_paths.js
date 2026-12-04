/**
 * FormatPaths 动态 I/O（本包自管，不依赖 KIT 的 linkChains/countSync）：
 * - 零件口 a–z：默认只留 a；接上后出现下一个（真实 add/remove）
 * - 输出：种子固定第一位；path_1…N + 模板控件由 path_count / +/- 同步
 * - +/- 输出：同一行各占一半（本包 DOM，不交给 KIT 路数按钮）
 * - 可选：若装了 OdinSamKit，仍可用其 labels（种子显示名等）
 */
import { app } from "../../scripts/app.js";

const NODE_TYPE = "FormatPaths";
const MAX_PATHS = 16;
const PART_LETTERS = "abcdefghijklmnopqrstuvwxyz";
const RETRY_MS = [0, 50, 150, 400, 1000, 2000];

function findWidget(node, name) {
    return (node.widgets || []).find((w) => w?.name === name) || null;
}

function findInput(node, name) {
    return (node.inputs || []).find((inp) => inp?.name === name) || null;
}

function findInputIndex(node, name) {
    return (node.inputs || []).findIndex((inp) => inp?.name === name);
}

function findOutputIndex(node, name) {
    return (node.outputs || []).findIndex((out) => out?.name === name);
}

function isSlotLinked(slot) {
    if (!slot) return false;
    if (slot.link != null && slot.link !== undefined) return true;
    if (Array.isArray(slot.links) && slot.links.length > 0) return true;
    return false;
}

function setWidgetVisible(widget, visible) {
    if (!widget) return;
    widget.hidden = !visible;
    widget.options = widget.options || {};
    widget.options.hidden = !visible;

    if (visible) {
        if (widget.__fpOrigType) {
            widget.type = widget.__fpOrigType;
            delete widget.__fpOrigType;
        }
        if (widget.__fpOrigComputeSize) {
            widget.computeSize = widget.__fpOrigComputeSize;
            delete widget.__fpOrigComputeSize;
        } else if (widget.computeSize && widget.__fpHiddenSize) {
            try {
                delete widget.computeSize;
            } catch (_) {
                widget.computeSize = undefined;
            }
            delete widget.__fpHiddenSize;
        }
    } else {
        if (widget.type !== "fpHidden") {
            widget.__fpOrigType = widget.type;
            if (Object.prototype.hasOwnProperty.call(widget, "computeSize")) {
                widget.__fpOrigComputeSize = widget.computeSize;
            }
        }
        widget.type = "fpHidden";
        widget.computeSize = () => [0, -4];
        widget.__fpHiddenSize = true;
        widget.computedHeight = 0;
        widget.elementHeight = 0;
    }

    try {
        const el = widget.element || widget.inputEl;
        const host =
            el?.closest?.("[class*='widget']") ||
            el?.parentElement ||
            null;
        for (const target of [el, host]) {
            if (!target?.style) continue;
            if (visible) {
                target.style.display = "";
                target.style.visibility = "";
                target.style.height = "";
                target.style.minHeight = "";
                target.style.maxHeight = "";
            } else {
                target.style.display = "none";
                target.style.visibility = "hidden";
                target.style.height = "0px";
                target.style.minHeight = "0px";
                target.style.maxHeight = "0px";
            }
        }
    } catch (_) {
        /* ignore */
    }
}

/**
 * 零件链式口：want = max(1, highestLinked + 2)
 */
function syncPartInputs(node) {
    if (!node.inputs) node.inputs = [];

    let highestLinked = -1;
    for (let i = 0; i < PART_LETTERS.length; i++) {
        if (isSlotLinked(findInput(node, PART_LETTERS[i]))) {
            highestLinked = i;
        }
    }
    const wantCount = Math.min(
        PART_LETTERS.length,
        Math.max(1, highestLinked + 2)
    );

    for (let i = PART_LETTERS.length - 1; i >= wantCount; i--) {
        const name = PART_LETTERS[i];
        const idx = findInputIndex(node, name);
        if (idx < 0) continue;
        if (isSlotLinked(node.inputs[idx])) continue;
        try {
            node.removeInput(idx);
        } catch (err) {
            console.warn("[FormatPaths] removeInput failed", name, err);
        }
    }

    for (let i = 0; i < wantCount; i++) {
        const name = PART_LETTERS[i];
        if (findInput(node, name)) continue;
        try {
            node.addInput(name, "*");
        } catch (err) {
            console.warn("[FormatPaths] addInput failed", name, err);
        }
    }

    applyPartLabels(node);
}

function applyPartLabels(node) {
    const links = app.graph?.links || {};
    for (let i = 0; i < PART_LETTERS.length; i++) {
        const name = PART_LETTERS[i];
        const inp = findInput(node, name);
        if (!inp) continue;

        let title = "";
        const linkId = inp.link;
        if (linkId != null && links[linkId]) {
            const link = links[linkId];
            const from = app.graph?.getNodeById?.(link.origin_id);
            title = String(from?.title || from?.getTitle?.() || "").trim();
        }
        inp.label = title ? `${title}(${name})` : name;
        try {
            inp.localized_name = inp.label;
        } catch (_) {
            /* ignore */
        }
    }
}

function getGraphLink(id) {
    const links = app.graph?.links;
    if (!links || id == null) return null;
    if (typeof links.get === "function") {
        return links.get(id) ?? links.get(String(id)) ?? links.get(Number(id)) ?? null;
    }
    return links[id] ?? links[String(id)] ?? null;
}

function sameNodeId(a, b) {
    return a === b || Number(a) === Number(b);
}

/** 按当前 outputs 数组下标，把连线的 origin_slot 对齐回去。 */
function reindexOutputLinks(node) {
    (node.outputs || []).forEach((out, index) => {
        if (!out) return;
        try {
            out.slot_index = index;
        } catch (_) {
            /* ignore */
        }
        const ids = Array.isArray(out.links) ? out.links : [];
        for (const id of ids) {
            const link = getGraphLink(id);
            if (!link) continue;
            if (Array.isArray(link)) {
                if (sameNodeId(link[1], node.id)) link[2] = index;
            } else if (sameNodeId(link.origin_id, node.id)) {
                link.origin_slot = index;
            }
        }
    });
}

/** 种子输出口永远在第 0 位，增减 path 时不删。 */
function ensureSeedOutputFirst(node) {
    if (!node.outputs) node.outputs = [];
    let idx = findOutputIndex(node, "seed");
    if (idx < 0) {
        try {
            node.addOutput("seed", "INT");
        } catch (err) {
            console.warn("[FormatPaths] addOutput seed failed", err);
        }
        idx = findOutputIndex(node, "seed");
    }
    if (idx > 0) {
        const [slot] = node.outputs.splice(idx, 1);
        node.outputs.unshift(slot);
        reindexOutputLinks(node);
    }
    const out = node.outputs[0];
    if (!out || out.name !== "seed") return;
    out.name = "seed";
    out.type = "INT";
    out.label = "种子";
    try {
        out.localized_name = "种子";
    } catch (_) {
        /* ignore */
    }
    out.hidden = false;
}

/**
 * 旧工作流没有种子口时，Comfy 会按槽位下标把 path_1 的线套到新的第 0 口。
 * 这里按保存时的输出名字把线绑回去。
 */
function rebindOutputLinksByName(node, info) {
    const saved = Array.isArray(info?.outputs) ? info.outputs : null;
    const nameByOldSlot = [];
    const linkToName = new Map();
    if (saved) {
        saved.forEach((out, index) => {
            const name = out?.name;
            if (!name) return;
            nameByOldSlot[index] = name;
            const ids = out?.links;
            if (!Array.isArray(ids)) return;
            for (const id of ids) linkToName.set(Number(id), name);
        });
    }

    // 先按保存时的槽位记下线，再移动种子口，避免移动过程改写 origin_slot。
    const links = app.graph?.links;
    const visit = (id, link) => {
        if (!link || linkToName.has(Number(id))) return;
        const originId = Array.isArray(link) ? link[1] : link.origin_id;
        if (!sameNodeId(originId, node.id)) return;
        const oldSlot = Array.isArray(link) ? link[2] : link.origin_slot;
        const name = nameByOldSlot[oldSlot];
        if (name) linkToName.set(Number(id), name);
    };
    if (links && typeof links.get === "function" && typeof links.forEach === "function") {
        links.forEach((link, id) => visit(id, link));
    } else if (links && typeof links === "object") {
        for (const id of Object.keys(links)) visit(id, links[id]);
    }

    ensureSeedOutputFirst(node);
    if (!saved || !saved.length) return;

    for (const out of node.outputs || []) out.links = [];
    for (const [id, name] of linkToName) {
        const idx = findOutputIndex(node, name);
        if (idx < 0) continue;
        const out = node.outputs[idx];
        out.links.push(id);
        const link = getGraphLink(id);
        if (!link) continue;
        if (Array.isArray(link)) {
            if (sameNodeId(link[1], node.id)) link[2] = idx;
        } else if (sameNodeId(link.origin_id, node.id)) {
            link.origin_slot = idx;
        }
    }
    for (const out of node.outputs || []) {
        if (!out.links || out.links.length === 0) out.links = null;
    }
}

function readPathCount(node) {
    const w = findWidget(node, "path_count");
    let target = parseInt(w?.value, 10);
    if (Number.isNaN(target)) target = 1;
    target = Math.min(MAX_PATHS, Math.max(1, target));
    if (w && w.value !== target) w.value = target;
    return target;
}

function syncOutputsAndTemplates(node) {
    ensureSeedOutputFirst(node);
    let target = readPathCount(node);

    // 已接线的更高编号输出会抬高 count
    for (let i = target; i < MAX_PATHS; i++) {
        const idx = findOutputIndex(node, `path_${i + 1}`);
        if (idx >= 0 && isSlotLinked(node.outputs[idx])) {
            target = i + 1;
        }
    }
    const countWidget = findWidget(node, "path_count");
    if (countWidget && countWidget.value !== target) {
        countWidget.value = target;
    }

    for (let i = MAX_PATHS; i > target; i--) {
        const name = `path_${i}`;
        const idx = findOutputIndex(node, name);
        if (idx < 0) continue;
        if (isSlotLinked(node.outputs[idx])) continue;
        try {
            node.removeOutput(idx);
        } catch (err) {
            console.warn("[FormatPaths] removeOutput failed", name, err);
        }
    }

    for (let i = 1; i <= target; i++) {
        const name = `path_${i}`;
        let idx = findOutputIndex(node, name);
        if (idx < 0) {
            try {
                node.addOutput(name, "STRING");
            } catch (err) {
                console.warn("[FormatPaths] addOutput failed", name, err);
            }
            idx = findOutputIndex(node, name);
        }
        if (idx < 0) continue;
        const out = node.outputs[idx];
        out.name = name;
        out.type = "STRING";
        out.label = name;
        try {
            out.localized_name = name;
        } catch (_) {
            /* ignore */
        }
        out.hidden = false;
    }

    for (let i = 1; i <= MAX_PATHS; i++) {
        const tw = findWidget(node, `template_${i}`);
        if (!tw) continue;
        const show = i <= target;
        setWidgetVisible(tw, show);
        if (show) {
            tw.label = `输出${i}`;
            if (i === 1 && (!tw.value || String(tw.value).trim() === "")) {
                tw.value = "{a}";
            }
        }
    }

    setWidgetVisible(countWidget, false);
}

function refreshNodeLayout(node) {
    if (!node || node.__fpRefreshing) return;
    node.__fpRefreshing = true;
    try {
        syncPartInputs(node);
        syncOutputsAndTemplates(node);
        try {
            const need = node.computeSize?.() || node.size || [320, 200];
            const w = Math.max(Number(node.size?.[0]) || 0, Number(need[0]) || 320);
            const h = Math.max(120, Number(need[1]) || 200);
            node.setSize?.([w, h]);
        } catch (_) {
            /* ignore */
        }
        node.setDirtyCanvas?.(true, true);
        app.graph?.setDirtyCanvas?.(true, true);
    } finally {
        node.__fpRefreshing = false;
    }
}

function scheduleRefresh(node) {
    const prev = node.__fpRetryTimers || [];
    for (const id of prev) {
        try {
            clearTimeout(id);
        } catch (_) {
            /* ignore */
        }
    }
    node.__fpRetryTimers = RETRY_MS.map((ms) =>
        setTimeout(() => {
            try {
                refreshNodeLayout(node);
            } catch (err) {
                console.warn("[FormatPaths] deferred refresh failed", err);
            }
        }, ms)
    );
}

function addPathOutput(node) {
    const w = findWidget(node, "path_count");
    if (!w) return;
    w.value = Math.min(MAX_PATHS, (parseInt(w.value, 10) || 1) + 1);
    refreshNodeLayout(node);
}

function removePathOutput(node) {
    const w = findWidget(node, "path_count");
    if (!w) return;
    const cur = Math.max(1, parseInt(w.value, 10) || 1);
    if (cur <= 1) return;
    const idx = findOutputIndex(node, `path_${cur}`);
    if (idx >= 0 && isSlotLinked(node.outputs[idx])) {
        console.warn("[FormatPaths] 请先断开 path_%d 的连线再减少输出", cur);
        return;
    }
    w.value = cur - 1;
    const tw = findWidget(node, `template_${cur}`);
    if (tw) tw.value = "";
    refreshNodeLayout(node);
}

function removeWidgetByName(node, name) {
    const widgets = node.widgets || [];
    for (let i = widgets.length - 1; i >= 0; i--) {
        if (widgets[i]?.name !== name) continue;
        const widget = widgets[i];
        if (typeof node.removeWidget === "function") {
            try {
                node.removeWidget(widget);
                continue;
            } catch (_) {
                /* 退回直接摘掉 */
            }
        }
        widgets.splice(i, 1);
    }
}

function pinButtonRow(node, widget) {
    const height = 40;
    widget.serialize = false;
    widget.computedHeight = height;
    widget.elementHeight = height;
    widget.computeSize = (width) => [
        Math.max(100, Number(width) || Number(node.size?.[0]) || 200),
        height,
    ];
}

function stylePathButton(btn, muted) {
    btn.type = "button";
    btn.className = "fp-btn";
    btn.style.cssText = [
        "appearance:none",
        "-webkit-appearance:none",
        "flex:1 1 0",
        "min-width:0",
        "width:auto",
        "box-sizing:border-box",
        "margin:0",
        "padding:0 10px",
        "height:38px",
        "border-radius:8px",
        `border:1px solid ${muted ? "#333333" : "#3a3a3a"}`,
        `background:${muted ? "#121212" : "#141414"}`,
        `color:${muted ? "#b0b0b0" : "#f0f0f0"}`,
        "font-size:12px",
        "font-weight:600",
        "line-height:1",
        "cursor:pointer",
        "user-select:none",
    ].join(";");
    const bg = muted ? "#121212" : "#141414";
    const border = muted ? "#333333" : "#3a3a3a";
    const color = muted ? "#b0b0b0" : "#f0f0f0";
    btn.onmouseenter = () => {
        btn.style.background = "#1c1c1c";
        btn.style.borderColor = "#d0d0d0";
        btn.style.color = "#ffffff";
    };
    btn.onmouseleave = () => {
        btn.style.background = bg;
        btn.style.borderColor = border;
        btn.style.color = color;
    };
}

/** Vue 画布会把按钮上的按下当成缩放，捕获阶段拦住再在抬起时触发。 */
function installPathButtonShield() {
    if (typeof document === "undefined") return;
    if (document.documentElement.dataset.fpBtnShield === "1") return;
    document.documentElement.dataset.fpBtnShield = "1";

    let armed = null;
    document.addEventListener(
        "pointerdown",
        (ev) => {
            if (ev.button != null && ev.button !== 0) return;
            const btn = ev.target?.closest?.(".fp-btn");
            if (!btn) return;
            armed = { btn, pointerId: ev.pointerId };
            ev.preventDefault();
            ev.stopImmediatePropagation();
        },
        true
    );

    const endPress = (ev, fire) => {
        if (!armed || armed.pointerId !== ev.pointerId) return;
        const btn = armed.btn;
        armed = null;
        ev.preventDefault();
        ev.stopImmediatePropagation();
        if (!fire || !btn?.isConnected) return;
        const under = document.elementFromPoint?.(ev.clientX, ev.clientY);
        if (under !== btn && !btn.contains?.(under)) return;
        try {
            btn.__fpClick?.();
        } catch (err) {
            console.warn("[FormatPaths] button click failed", err);
        }
    };

    document.addEventListener("pointerup", (ev) => endPress(ev, true), true);
    document.addEventListener("pointercancel", (ev) => endPress(ev, false), true);
    document.addEventListener(
        "click",
        (ev) => {
            if (!ev.target?.closest?.(".fp-btn")) return;
            ev.preventDefault();
            ev.stopImmediatePropagation();
        },
        true
    );
}

function clearButtonHostChrome(row) {
    try {
        const host = row.closest?.(".dom-widget") || row.parentElement;
        if (!host?.style) return;
        host.style.background = "transparent";
        host.style.border = "none";
        host.style.boxShadow = "none";
        host.style.padding = "0";
        host.style.margin = "0";
    } catch (_) {
        /* ignore */
    }
}

function ensureControlButtons(node) {
    installPathButtonShield();
    removeWidgetByName(node, "+ 输出");
    removeWidgetByName(node, "- 输出");

    const existing = findWidget(node, "fp_path_buttons");
    const existingRow = existing?.element?.classList?.contains("fp-btn-row")
        ? existing.element
        : existing?.element?.querySelector?.(".fp-btn-row");
    if (existingRow) {
        const buttons = existingRow.querySelectorAll("button.fp-btn");
        if (buttons[0]) buttons[0].__fpClick = () => addPathOutput(node);
        if (buttons[1]) buttons[1].__fpClick = () => removePathOutput(node);
        pinButtonRow(node, existing);
        return;
    }
    if (existing) removeWidgetByName(node, "fp_path_buttons");

    const row = document.createElement("div");
    row.className = "fp-btn-row";
    row.style.cssText = [
        "display:flex",
        "flex-direction:row",
        "align-items:center",
        "gap:8px",
        "width:100%",
        "box-sizing:border-box",
        "margin:0",
        "padding:0",
        "height:40px",
        "background:transparent",
    ].join(";");

    const plus = document.createElement("button");
    plus.textContent = "+ 输出";
    stylePathButton(plus, false);
    plus.__fpClick = () => addPathOutput(node);

    const minus = document.createElement("button");
    minus.textContent = "- 输出";
    stylePathButton(minus, true);
    minus.__fpClick = () => removePathOutput(node);

    row.appendChild(plus);
    row.appendChild(minus);

    if (typeof node.addDOMWidget !== "function") {
        const plusWidget = node.addWidget("button", "+ 输出", null, () => addPathOutput(node));
        const minusWidget = node.addWidget("button", "- 输出", null, () => removePathOutput(node));
        if (plusWidget) plusWidget.serialize = false;
        if (minusWidget) minusWidget.serialize = false;
        return;
    }

    const widget = node.addDOMWidget("fp_path_buttons", "fp_btn_row", row, {
        serialize: false,
    });
    widget.name = "fp_path_buttons";
    widget.label = "";
    widget.element = widget.element || row;
    widget.serialize = false;
    pinButtonRow(node, widget);
    clearButtonHostChrome(row);
    setTimeout(() => clearButtonHostChrome(row), 0);
    setTimeout(() => clearButtonHostChrome(row), 50);
}

app.registerExtension({
    name: "OdinSam.FormatPaths.DynamicIO",

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData?.name !== NODE_TYPE) return;

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const result = onNodeCreated?.apply(this, arguments);
            try {
                ensureControlButtons(this);
                scheduleRefresh(this);
            } catch (err) {
                console.warn("[FormatPaths] onNodeCreated failed", err);
            }
            return result;
        };

        const onConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function (info) {
            const result = onConfigure?.apply(this, arguments);
            try {
                rebindOutputLinksByName(this, info);
                ensureControlButtons(this);
                scheduleRefresh(this);
            } catch (err) {
                console.warn("[FormatPaths] onConfigure failed", err);
            }
            return result;
        };

        const onConnectionsChange = nodeType.prototype.onConnectionsChange;
        nodeType.prototype.onConnectionsChange = function () {
            const result = onConnectionsChange?.apply(this, arguments);
            try {
                refreshNodeLayout(this);
            } catch (err) {
                console.warn("[FormatPaths] onConnectionsChange failed", err);
            }
            return result;
        };
    },
});
