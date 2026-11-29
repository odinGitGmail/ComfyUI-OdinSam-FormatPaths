"""多路径格式化节点：命名零件 a–z + 多模板 → 多路 STRING。"""

from __future__ import annotations

import re
import string
from typing import Any


# 匹配 {a} 或带格式说明的 {c:04d}
_PLACEHOLDER_RE = re.compile(r"\{([a-z])(?:![^:]*)?(?::[^}]*)?\}")

MAX_PATHS = 16
_PART_NAMES = list(string.ascii_lowercase)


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
    CATEGORY = "text"
    DESCRIPTION = (
        "多路径格式化：接线零件 a–z，为每路输出填写模板（如 {a}/{d}/{b}）。"
        "模板引用未接线或空值的零件时会报错停跑。"
    )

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
    "FormatPaths": "多路径格式化",
}
