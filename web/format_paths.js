/**
 * FormatPaths 动态 I/O（本包自管，不依赖 KIT 的 linkChains/countSync）：
 * - 零件口 a–z：默认只留 a；接上后出现下一个（真实 add/remove）
 * - 输出 path_1…N + 模板控件：由 path_count / +/- 同步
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

function readPathCount(node) {
    const w = findWidget(node, "path_count");
    let target = parseInt(w?.value, 10);
    if (Number.isNaN(target)) target = 1;
    target = Math.min(MAX_PATHS, Math.max(1, target));
    if (w && w.value !== target) w.value = target;
    return target;
}

function syncOutputsAndTemplates(node) {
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

function ensureControlButtons(node) {
    if ((node.widgets || []).some((w) => w.name === "+ 输出")) return;

    node.addWidget("button", "+ 输出", null, () => {
        const w = findWidget(node, "path_count");
        if (!w) return;
        w.value = Math.min(MAX_PATHS, (parseInt(w.value, 10) || 1) + 1);
        refreshNodeLayout(node);
    });

    node.addWidget("button", "- 输出", null, () => {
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
    });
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
        nodeType.prototype.onConfigure = function () {
            const result = onConfigure?.apply(this, arguments);
            try {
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
