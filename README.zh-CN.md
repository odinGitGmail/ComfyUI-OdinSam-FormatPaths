<div align="center">
  <h1>OdinSam FormatPaths（多路径格式化）</h1>
  <p>
    <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg"></a>
    <a href="pyproject.toml"><img alt="Version" src="https://img.shields.io/badge/version-1.2.2-blue.svg"></a>
    <a href="https://github.com/comfyanonymous/ComfyUI"><img alt="ComfyUI" src="https://img.shields.io/badge/ComfyUI-Custom%20Node-00b894.svg"></a>
    <a href="https://www.python.org/"><img alt="Python" src="https://img.shields.io/badge/Python-%3E%3D3.9-3776AB.svg"></a>
    <a href="https://registry.comfy.org"><img alt="Registry" src="https://img.shields.io/badge/Registry-odinsam--format--paths-6c5ce7.svg"></a>
  </p>
  <p>
    <a href="README.md">English</a> ·
    <a href="README.zh-CN.md">中文</a>
  </p>
  <p>
    ComfyUI <b>多路径格式化节点</b>：把零件接到 <code>a</code>–<code>z</code>，
    为每路写模板（如 <code>{a}/{d}/{b}</code>），输出多路 <code>STRING</code>
    （常接到「保存图像」的文件名前缀）。
  </p>
  <p>
    <b>节点：</b> <code>FormatPaths</code> /
    多路径格式化 (OdinSam)<br>
    <b>分类：</b> <code>OdinSam/FormatPaths</code> ·
    <b>Registry：</b> <code>odinsam-format-paths</code>
  </p>
  <p>
    <img src="docs/images/node.png" alt="多路径格式化节点外观" width="420">
  </p>
</div>

## 功能

| 能力 | 说明 |
|------|------|
| 零件口 | 默认只有 `a`；接上后出现下一个，最多 `z` |
| 多路输出 | 默认 1 路；**+ 输出** / **- 输出** 增减（最多 16） |
| 模板 | 每路一个模板框；支持 `{c:04d}` 等 `str.format` 写法 |
| 校验 | 模板引用未接线 / 空值零件，或模板为空 → **报错停跑** |
| 显示名 | 装 KIT 后，已接线口可显示为 `上游标题(a)` |
| OdinSamKit | 可选：链式口、动态输出、分区折叠 |

## 与 OdinSamKit

**业务逻辑不依赖 KIT。** 未安装时节点仍可运行（界面会退化为大口列表）。

| 项 | 要求 |
|----|------|
| **最低 KIT 版本** | **OdinSamKit ≥ 0.2.8** |
| 探测 | 浏览器控制台：`window.OdinSamKit.version` |
| 关系 | **弱依赖 / 可选增强** |

嵌入配置含 `linkChains`、`countSync`、`countButtons`、`sections`（零件 / 模板）与 `labelFrom: upstreamTitle`。

## 安装

```bash
cd ComfyUI/custom_nodes
git clone https://github.com/odinGitGmail/ComfyUI-OdinSam-FormatPaths.git FormatPaths
# 可选 UI 增强
git clone <OdinSamKit 地址> OdinSamKit
```

或把 `FormatPaths`（以及可选的 `OdinSamKit`）放到 `custom_nodes` 后重启 ComfyUI。

也可通过 Registry / Manager 安装： **`odinsam-format-paths`**。

节点菜单：**多路径格式化 (OdinSam)**（分类 `OdinSam/FormatPaths`）。

## 最小连线

```text
[字符串/目录零件…] → a, b, c…
节点内填写模板，如 {a}/{b}/{c}
需要多路时点 + 输出
path_1 / path_2 … → [保存图像] 文件名前缀
```

示例：

```text
a=定妆照  d=2026-11-29  b=远景  c=近景
path_1 → {a}/{d}/{b}  →  定妆照/2026-11-29/远景
path_2 → {a}/{d}/{c}  →  定妆照/2026-11-29/近景
```

## 许可证

MIT
