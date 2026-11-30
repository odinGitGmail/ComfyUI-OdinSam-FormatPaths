"""多路径格式化节点：命名零件 a–z + 多模板 → 多路 STRING。"""

from __future__ import annotations

import json
import re
import string
from typing import Any


# 匹配 {a} 或带格式说明的 {c:04d}
_PLACEHOLDER_RE = re.compile(r"\{([a-z])(?:![^:]*)?(?::[^}]*)?\}")

MAX_PATHS = 16
_PART_NAMES = list(string.ascii_lowercase)

# OdinSamKit ≥0.2.8：链式口 / count 同步 / +/- / 上游 title / 分区∩count（可选增强）
_KIT_CONFIG: dict[str, Any] = {
    "version": 1,
    "labels": {},
    "linkChains": [
        {
            "side": "input",
            "letters": "a-z",
            "type": "*",
            "min": 1,
            "labelFrom": "upstreamTitle",
            "labelFormat": "{title}({name})",
        }
    ],
    "countSync": [
        {
            "watch": "path_count",
            "min": 1,
            "max": MAX_PATHS,
            "outputs": {
                "prefix": "path_",
                "type": "STRING",
                "start": 1,
                "labelPrefix": "path_",
            },
            "widgets": {
                "prefix": "template_",
                "start": 1,
                "labelPrefix": "模板 ",
            },
        }
    ],
    "countButtons": [
        {
            "watch": "path_count",
            "plusName": "+ 输出",
            "minusName": "- 输出",
            "plusLabel": "+ 输出",
            "minusLabel": "- 输出",
            "hideWatch": True,
        }
    ],
    "sections": [
        {
            "id": "parts",
            "title": "零件",
            # 无 widgets：KIT≥0.2.8 将标题插到控件区顶部；折叠时对链式口 remove/hide
            "widgets": [],
            "inputs": list(_PART_NAMES),
            "defaultCollapsed": False,
        },
        {
            "id": "templates",
            "title": "模板",
            # path_count 由 hideWatch 隐藏，勿放入分区；显隐 = 分区展开 ∧ count 允许
            "widgets": [f"template_{i}" for i in range(1, MAX_PATHS + 1)]
            + ["+ 输出", "- 输出"],
            "inputs": [],
            "defaultCollapsed": False,
        },
    ],
    "visibility": [],
}

_DESC_TEXT = (
    "多路径格式化：接线零件 a–z，为每路输出填写模板（如 {a}/{d}/{b}）。"
    "模板引用未接线或空值的零件时会报错停跑。"
    "可选安装 OdinSamKit（≥0.2.8）以获得链式输入、动态输出与分区折叠。"
)


def _embed_kit_description(description: str, config: dict[str, Any]) -> str:
    """弱依赖嵌入 KIT 配置：能 import 则用官方 helper，否则手写标记块。"""
    try:
        from OdinSamKit.kit import embed_kit_config  # type: ignore

        return embed_kit_config(description, config)
    except Exception:
        begin, end = "@@ODINSAM_KIT@@", "@@/ODINSAM_KIT@@"
        payload = json.dumps(config, ensure_ascii=False, separators=(",", ":"))
        return f"{(description or '').rstrip()}\n\n{begin}\n{payload}\n{end}"


class FormatPaths:
    """格式化文本的多输出版：每路一条模板，缺线/空值报错停跑。"""

    @classmethod
    def INPUT_TYPES(cls):
        optional: dict[str, tuple] = {}
        for name in _PART_NAMES:
            # forceInput：只接受接线；未接线则不进入 kwargs
            optional[name] = ("*", {"forceInput": True})
        for i in range(1, MAX_PATHS + 1):
            optional[f"template_{i}"] = (
                "STRING",
                {
                    "default": "{a}" if i == 1 else "",
                    "multiline": False,
                },
            )
        return {
            "required": {
                "path_count": (
                    "INT",
                    {"default": 1, "min": 1, "max": MAX_PATHS, "step": 1},
                ),
            },
            "optional": optional,
        }

    RETURN_TYPES = ("STRING",) * MAX_PATHS
    RETURN_NAMES = tuple(f"path_{i}" for i in range(1, MAX_PATHS + 1))
    FUNCTION = "format_paths"
    CATEGORY = "OdinSam/FormatPaths"
    DESCRIPTION = _embed_kit_description(_DESC_TEXT, _KIT_CONFIG)

    @classmethod
    def _collect_parts(cls, kwargs: dict[str, Any]) -> dict[str, Any]:
        """保留原始类型，便于 {c:04d} 等格式说明；空值仍按文本判断。"""
        parts: dict[str, Any] = {}
        for name in _PART_NAMES:
            if name not in kwargs:
                continue
            raw = kwargs[name]
            if raw is None:
                continue
            parts[name] = raw
        return parts

    @classmethod
    def _keys_in_template(cls, template: str) -> list[str]:
        # 保序去重
        seen: set[str] = set()
        ordered: list[str] = []
        for key in _PLACEHOLDER_RE.findall(template):
            if key not in seen:
                seen.add(key)
                ordered.append(key)
        return ordered

    @classmethod
    def _is_empty_part(cls, value: Any) -> bool:
        if isinstance(value, str):
            return value.strip() == ""
        # 数字 0 等视为有效内容
        return False

    @classmethod
    def _format_one(cls, template: str, parts: dict[str, Any], path_index: int) -> str:
        template = (template or "").strip()
        if not template:
            raise ValueError(f"FormatPaths: path_{path_index} 的模板为空，请填写后再运行。")

        keys = cls._keys_in_template(template)
        if not keys:
            # 允许纯字面量路径
            return template

        missing = [k for k in keys if k not in parts]
        if missing:
            raise ValueError(
                f"FormatPaths: path_{path_index} 模板引用了未接线的零件: "
                + ", ".join(f"{{{k}}}" for k in missing)
            )

        empty = [k for k in keys if cls._is_empty_part(parts[k])]
        if empty:
            raise ValueError(
                f"FormatPaths: path_{path_index} 零件值为空: "
                + ", ".join(f"{{{k}}}" for k in empty)
            )

        try:
            return template.format(**{k: parts[k] for k in keys})
        except (KeyError, ValueError, IndexError) as exc:
            raise ValueError(
                f"FormatPaths: path_{path_index} 模板格式化失败: {template!r} ({exc})"
            ) from exc

    def format_paths(self, path_count: int, **kwargs):
        count = int(path_count)
        count = max(1, min(MAX_PATHS, count))
        parts = self._collect_parts(kwargs)

        results: list[str] = []
        for i in range(1, MAX_PATHS + 1):
            if i <= count:
                template = kwargs.get(f"template_{i}", "")
                if template is None:
                    template = ""
                results.append(self._format_one(str(template), parts, i))
            else:
                results.append("")
        return tuple(results)


NODE_CLASS_MAPPINGS = {
    "FormatPaths": FormatPaths,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "FormatPaths": "多路径格式化 (OdinSam)",
}
