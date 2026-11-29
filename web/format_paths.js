/**
 * FormatPaths — 动态零件输入 + 动态输出口
 * - 零件口：默认只显示 a；a 接上后出现 b，依次类推（最多 z）
 * - 输出口：默认 1 路；+ / - 增减，并同步 template_N 可见性
 */

import { app } from "../../scripts/app.js";

const NODE_TYPE = "FormatPaths";
const MAX_PATHS = 16;
const PART_LETTERS = "abcdefghijklmnopqrstuvwxyz";

function getPathCountWidget(node) {
    return node.widgets?.find((w) => w.name === "path_count");
}

function getTemplateWidget(node, index) {
    return node.widgets?.find((w) => w.name === `template_${index}`);
}

function setWidgetVisible(widget, visible) {
    if (!widget) return;
    widget.hidden = !visible;
    try {
        if (widget.options) widget.options.hidden = !visible;
    } catch (_) {}
    if (widget.element) {
        widget.element.style.display = visible ? "" : "none";
    }
    // ComfyUI 新前端：部分控件用 parentElement
    try {
        const el = widget.inputEl || widget.element;
        if (el?.closest?.(".widget")) {
            el.closest(".widget").style.display = visible ? "" : "none";
        }
    } catch (_) {}
}

function findPartInput(node, letter) {
    return (node.inputs || []).find((inp) => inp?.name === letter);
}

function isInputLinked(inp) {
    if (!inp) return false;
    if (inp.link != null && inp.link !== undefined) return true;
    if (Array.isArray(inp.links) && inp.links.length > 0) return true;
    return false;
}

/**
 * 零件口渐显：已连接的最高字母 + 下一个空位；至少保留 a。
 * 例如已接 a,b → 显示 a,b,c
 */
function syncPartInputs(node) {
    let highestLinked = -1;
    for (let i = 0; i < PART_LETTERS.length; i++) {
        const inp = findPartInput(node, PART_LETTERS[i]);
        if (isInputLinked(inp)) {
            highestLinked = i;
        }
    }

    const showUntil = Math.min(
        PART_LETTERS.length - 1,
        Math.max(0, highestLinked + 1)
    );

    for (let i = 0; i < PART_LETTERS.length; i++) {
        const inp = findPartInput(node, PART_LETTERS[i]);
        if (!inp) continue;
        const show = i <= showUntil;
        inp.hidden = !show;
        // 兼容部分前端用的标记
        try {
            inp.shape = show ? (inp.shape ?? 0) : -1;
        } catch (_) {}
    }
}

function syncOutputsAndTemplates(node) {
    const countWidget = getPathCountWidget(node);
    if (!countWidget) return;

    let target = parseInt(countWidget.value, 10);
    if (Number.isNaN(target)) target = 1;
    target = Math.min(MAX_PATHS, Math.max(1, target));
    if (countWidget.value !== target) {
        countWidget.value = target;
    }

    let current = (node.outputs || []).length;
    while (current > target) {
        const last = node.outputs[current - 1];
        if (last?.links && last.links.length > 0) {
            countWidget.value = current;
            target = current;
            break;
        }
        node.removeOutput(current - 1);
        current--;
    }
    while (current < target) {
        const idx = current + 1;
        node.addOutput(`path_${idx}`, "STRING");
        current++;
    }

    for (let i = 0; i < (node.outputs || []).length; i++) {
        const out = node.outputs[i];
        if (out) {
            out.name = `path_${i + 1}`;
            out.type = "STRING";
            out.label = `path_${i + 1}`;
            out.hidden = false;
        }
    }

    for (let i = 1; i <= MAX_PATHS; i++) {
        const tw = getTemplateWidget(node, i);
        if (!tw) continue;
        const show = i <= target;
        setWidgetVisible(tw, show);
        if (show) {
            tw.label = `模板 ${i}`;
            if (i === 1 && (!tw.value || String(tw.value).trim() === "")) {
                tw.value = "{a}";
            }
        }
    }

    setWidgetVisible(countWidget, false);
}

function refreshNodeLayout(node) {
    syncPartInputs(node);
    syncOutputsAndTemplates(node);

    const need = node.computeSize?.() || node.size || [320, 200];
    const w = Math.max(Number(node.size?.[0]) || 0, Number(need[0]) || 320);
    // 高度随可见口收缩，允许变矮
    const h = Math.max(160, Number(need[1]) || 200);
    node.setSize([w, h]);
    node.graph?.setDirtyCanvas?.(true, true);
}

function ensureControlButtons(node) {
    if ((node.widgets || []).some((w) => w.name === "+ 输出")) {
        return;
    }

    node.addWidget("button", "+ 输出", null, () => {
        const w = getPathCountWidget(node);
        if (!w) return;
        w.value = Math.min(MAX_PATHS, (parseInt(w.value, 10) || 1) + 1);
        refreshNodeLayout(node);
    });

    node.addWidget("button", "- 输出", null, () => {
        const w = getPathCountWidget(node);
        if (!w) return;
        const cur = Math.max(1, parseInt(w.value, 10) || 1);
        if (cur <= 1) return;
        const last = node.outputs?.[cur - 1];
        if (last?.links && last.links.length > 0) {
            console.warn("[FormatPaths] 请先断开 path_%d 的连线再减少输出", cur);
            return;
        }
        w.value = cur - 1;
        const tw = getTemplateWidget(node, cur);
        if (tw) tw.value = "";
        refreshNodeLayout(node);
    });
}

app.registerExtension({
    name: "FormatPaths.DynamicIO",

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData?.name !== NODE_TYPE) return;

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = onNodeCreated?.apply(this, arguments);
            ensureControlButtons(this);
            setTimeout(() => refreshNodeLayout(this), 0);
            return r;
        };

        const onConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function (info) {
            const r = onConfigure?.apply(this, arguments);
            ensureControlButtons(this);
            setTimeout(() => refreshNodeLayout(this), 0);
            return r;
        };

        // 连线/断线时刷新零件口可见性
        const onConnectionsChange = nodeType.prototype.onConnectionsChange;
        nodeType.prototype.onConnectionsChange = function (
            type,
            slotIndex,
            isConnected,
            link,
            ioSlot
        ) {
            const r = onConnectionsChange?.apply(this, arguments);
            // type: 1=input, 2=output（LiteGraph）
            try {
                refreshNodeLayout(this);
            } catch (e) {
                console.warn("[FormatPaths] refresh failed", e);
            }
            return r;
        };
    },
});
