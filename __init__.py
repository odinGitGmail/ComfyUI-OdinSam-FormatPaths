"""ComfyUI FormatPaths — 多路径格式化扩展。"""

from .nodes import NODE_CLASS_MAPPINGS, NODE_DISPLAY_NAME_MAPPINGS

# 动态 UI 由 OdinSamKit 读取 DESCRIPTION 配置；本包不再提供前端扩展
# WEB_DIRECTORY 保留空壳目录，便于以后若需少量自有 JS 再启用
WEB_DIRECTORY = "./web"

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]
