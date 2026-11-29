/**
 * FormatPaths — 动态输出口与模板控件
 * 默认 1 路；通过 + / - 增减 path_count，并同步输出端口与 template_N 可见性。
 */

import { app } from "../../scripts/app.js";

const NODE_TYPE = "FormatPaths";
const MAX_PATHS = 16;

function getPathCountWidget(node) {
    return node.widgets?.find((w) => w.name === "path_count");
}

function getTemplateWidget(node, index) {
    return node.widgets?.find((w) => w.name === `template_${index}`);
}

function setWidgetVisible(widget, visible) {
    if (!widget) return;
    widget.hidden = !visible;
    // 部分前端用 computeSize 读这个标记
    if (widget.element) {
        widget.element.style.display = visible ? "" : "none";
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

    // 同步输出端口数量
    let current = (node.outputs || []).length;
    while (current > target) {
        const last = node.outputs[current - 1];
        if (last?.links && last.links.length > 0) {
            // 仍有连线时不再强删，并把数量抬回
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

    // 重命名已有输出口，避免旧状态残留
    for (let i = 0; i < (node.outputs || []).length; i++) {
        const out = node.outputs[i];
        if (out) {
            out.name = `path_${i + 1}`;
            out.type = "STRING";
            out.label = `path_${i + 1}`;
        }
    }

    // 模板控件：只用到的显示，其余隐藏
    for (let i = 1; i <= MAX_PATHS; i++) {
        const tw = getTemplateWidget(node, i);
        if (!tw) continue;
        setWidgetVisible(tw, i <= target);
        if (i <= target) {
            tw.label = `模板 ${i}`;
            if (!tw.value && i === 1) {
                tw.value = "{a}";
            }
        }
    }

    // path_count 本身由 +/- 控制，可隐藏数值框减少干扰（保留序列化）
    if (countWidget) {
        setWidgetVisible(countWidget, false);
    }

    const need = node.computeSize?.() || node.size || [300, 200];
    const curW = Number(node.size?.[0]) || 0;
    const curH = Number(node.size?.[1]) || 0;
    node.setSize([Math.max(curW, need[0] || 300), Math.max(curH, need[1] || 200)]);
    node.graph?.setDirtyCanvas?.(true, true);
}

function ensureControlButtons(node) {
    if ((node.widgets || []).some((w) => w.name === "+ 输出")) {
        return;
    }

    node.addWidget("button", "+ 输出", null, () => {
        const w = getPathCountWidget(node);
        if (!w) return;
        const next = Math.min(MAX_PATHS, (parseInt(w.value, 10) || 1) + 1);
        w.value = next;
        syncOutputsAndTemplates(node);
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
        // 清空被移除那路的模板，避免下次加回时残留
        const tw = getTemplateWidget(node, cur);
        if (tw) tw.value = "";
        syncOutputsAndTemplates(node);
    });
}

app.registerExtension({
    name: "FormatPaths.DynamicOutputs",

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData?.name !== NODE_TYPE) return;

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = onNodeCreated?.apply(this, arguments);
            ensureControlButtons(this);
            // 新节点：收敛到 path_count 指定的输出数
            setTimeout(() => syncOutputsAndTemplates(this), 0);
            return r;
        };

        const onConfigure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function (info) {
            const r = onConfigure?.apply(this, arguments);
            ensureControlButtons(this);
            setTimeout(() => syncOutputsAndTemplates(this), 0);
            return r;
        };
    },
});
