"""ComfyUI FormatPaths — 多路径格式化扩展。"""

from .nodes import NODE_CLASS_MAPPINGS, NODE_DISPLAY_NAME_MAPPINGS

# 动态口 / +/- / 模板显隐：web/format_paths.js
# OdinSamKit 仅可选（DESCRIPTION 内 labels）
WEB_DIRECTORY = "./web"

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]
