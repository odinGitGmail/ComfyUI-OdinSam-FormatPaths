"""多路径格式化节点：命名零件 a–z + 多模板 → 多路 STRING。"""

from __future__ import annotations

import json
import re
import string
import time
from typing import Any


# 纯占位：{seed} 与 {a}…{z}（不支持 {c:05} 等格式说明）
_PLACEHOLDER_RE = re.compile(r"\{(seed|[a-z])\}")
# ComfyUI 保存图像同款：%date:yyyyMMdd%
_DATE_TOKEN_RE = re.compile(r"%date:([^%]+)%", re.IGNORECASE)

MAX_PATHS = 16
_PART_NAMES = list(string.ascii_lowercase)

# OdinSamKit ≥0.2.8：链式口 / count 同步 / +/- / 上游 title（无分区标题）
_KIT_CONFIG: dict[str, Any] = {
    "version": 1,
    "labels": {
        "seed": "种子",
    },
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
                "labelPrefix": "输出",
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
    "sections": [],
    "visibility": [],
}

_DESC_TEXT = (
    "多路径格式化：自带种子 seed（INT，默认 0），可与零件 a–z 写入模板（如 {seed}/{a}）。"
    "支持 ComfyUI 日期占位 %date:yyyyMMdd%。"
    "需要正则替换时，请将输出接到官方节点 Replace Text (Regex)（标准 re.sub）。"
    "模板引用未接线或空值的零件时会报错停跑。"
    "可选安装 OdinSamKit（≥0.2.8）以获得链式输入与动态输出。"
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


def _apply_date_format(fmt: str, now: time.struct_time) -> str:
    """按 ComfyUI %date:FORMAT% 规范展开（yyyy/MM/dd/hh/mm/ss 等）。"""
    mapping = (
        ("yyyy", f"{now.tm_year:04d}"),
        ("yy", f"{now.tm_year % 100:02d}"),
        ("MM", f"{now.tm_mon:02d}"),
        ("M", str(now.tm_mon)),
        ("dd", f"{now.tm_mday:02d}"),
        ("d", str(now.tm_mday)),
        ("hh", f"{now.tm_hour:02d}"),
        ("h", str(now.tm_hour)),
        ("mm", f"{now.tm_min:02d}"),
        ("m", str(now.tm_min)),
        ("ss", f"{now.tm_sec:02d}"),
        ("s", str(now.tm_sec)),
    )
    out = fmt
    for token, value in mapping:
        out = out.replace(token, value)
    return out


def _expand_date_tokens(text: str) -> str:
    now = time.localtime()

    def _repl(match: re.Match[str]) -> str:
        return _apply_date_format(match.group(1), now)

    return _DATE_TOKEN_RE.sub(_repl, text)


class FormatPaths:
    """格式化文本的多输出版：每路一条模板，缺线/空值报错停跑。"""

    @classmethod
    def INPUT_TYPES(cls):
        optional: dict[str, tuple] = {}
        for name in _PART_NAMES:
            # forceInput：只接受接线；未接线则不进入 kwargs
            optional[name] = ("*", {"forceInput": True})
        _template_tooltip = (
            "输出路径模板。"
            "零件：{a}–{z}（需接线）；种子：{seed}。"
            "日期（与保存图像一致）：%date:yyyyMMdd%、%date:yyyy-MM-dd% 等。"
            "示例：{seed}/%date:yyyyMMdd%/{a}。"
            "正则请接官方节点 Replace Text (Regex)，勿写在本框内。"
        )
        for i in range(1, MAX_PATHS + 1):
            optional[f"template_{i}"] = (
                "STRING",
                {
                    "default": "{a}" if i == 1 else "",
                    "multiline": False,
                    "tooltip": _template_tooltip,
                },
            )
        return {
            "required": {
                "seed": (
                    "INT",
                    {
                        "default": 0,
                        "min": 0,
                        "max": 0xFFFFFFFFFFFFFFFF,
                        "step": 1,
                        "tooltip": (
                            "种子数值，默认 0（固定）。"
                            "在模板中用 {seed} 引用；可手填或接线。"
                        ),
                    },
                ),
                "path_count": (
                    "INT",
                    {
                        "default": 1,
                        "min": 1,
                        "max": MAX_PATHS,
                        "step": 1,
                        "tooltip": "输出路径路数；也可用 + 输出 / - 输出 增减。",
                    },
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
        """零件原值原样保留，仅用于拼路径。"""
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

        # 先展开日期，再替换零件；零件值本身不修改
        text = _expand_date_tokens(template)

        keys = cls._keys_in_template(text)
        if not keys:
            return text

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

        def _repl(match: re.Match[str]) -> str:
            key = match.group(1)
            return str(parts[key])

        return _PLACEHOLDER_RE.sub(_repl, text)

    def format_paths(self, seed: int, path_count: int, **kwargs):
        count = int(path_count)
        count = max(1, min(MAX_PATHS, count))
        parts = self._collect_parts(kwargs)
        # seed 控件原值不改写，仅注入模板占位 {seed}
        parts["seed"] = int(seed)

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
