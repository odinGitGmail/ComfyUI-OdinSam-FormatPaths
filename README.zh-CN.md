<div align="center">
  <h1>Format Paths（多路径格式化）</h1>
  <p>
    <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg"></a>
    <a href="pyproject.toml"><img alt="Version" src="https://img.shields.io/badge/version-1.2.0-blue.svg"></a>
    <a href="https://github.com/comfyanonymous/ComfyUI"><img alt="ComfyUI" src="https://img.shields.io/badge/ComfyUI-Custom%20Node-00b894.svg"></a>
    <a href="https://www.python.org/"><img alt="Python" src="https://img.shields.io/badge/Python-%3E%3D3.9-3776AB.svg"></a>
    <a href="https://registry.comfy.org"><img alt="Registry" src="https://img.shields.io/badge/Registry-odinsam--format--paths-6c5ce7.svg"></a>
  </p>
  <p>
    <a href="README.md">English</a> ·
    <a href="README.zh-CN.md">中文</a>
  </p>
  <p>
    ComfyUI 自定义节点：在 <b>格式化文本（Format Text）</b> 思路上，
    扩展为 <b>多路目录 / 文件名前缀输出</b>。
  </p>
  <p>
    把零件接到 <code>a</code>–<code>z</code>，为每路写模板
    （如 <code>{a}/{d}/{b}</code>），再把各 <code>path_N</code>
    接到保存图像的 <b>文件名前缀</b>。
  </p>
  <p>
    <b>节点：</b> <code>FormatPaths</code> /
    多路径格式化 (OdinSam) / Format Paths<br>
    <b>分类：</b> <code>OdinSam/FormatPaths</code> ·
    <b>Registry：</b> <code>odinsam-format-paths</code>
  </p>
  <p>
    <img
      alt="多路径格式化 (OdinSam) 节点外观"
      src="docs/images/format-paths-node.png"
      width="420"
    />
  </p>
</div>

## 功能

- 零件口与输出口类似：默认只有 **`a`**；接上 `a` 后出现 `b`，依次到 `z`
- 默认 **1** 路输出；用 **+ 输出** / **- 输出** 增减（最多 **16** 路）
- 每一路对应一个模板输入框
- 支持 Python `str.format` 写法，例如 `{c:04d}`
- 模板引用了 **未接线** 或 **空值** 零件时：**报错停跑**
- 可选配合 **OdinSamKit**：链式输入、动态输出、`上游标题(a)` 显示名、分区折叠

## 与 OdinSamKit 的兼容性

本节点的**业务逻辑不依赖** KIT：未安装时仍可加载并格式化路径（界面会退化为大口控件，体验较差）。

动态 UI（链式口 / `+/-` / 模板路数 / 上游 title 显示名 / 分区）由 DESCRIPTION 内嵌配置驱动，需要：

| 项目 | 要求 |
|------|------|
| **最低 KIT 版本** | **OdinSamKit ≥ 0.2.8** |
| 探测 | 浏览器控制台：`window.OdinSamKit.version` |
| 关系 | **弱依赖 / 可选增强**：不装也能跑；装了 UI 才完整 |

低于 `0.2.8` 的 KIT 可能缺少：分区 ∩ countSync、链式口分区折叠、高度保持等修复，请升级 KIT。

## 示例

零件：

| 零件 | 值 |
|------|-----|
| `a` | `定妆照` |
| `d` | `2026-11-29` |
| `b` | `远景` |
| `c` | `近景` |

模板：

```text
path_1 → {a}/{d}/{b}
path_2 → {a}/{d}/{c}
```

结果：

```text
定妆照/2026-11-29/远景
定妆照/2026-11-29/近景
```

## 安装

### ComfyUI-Manager（发布到 Registry 之后）

搜索 **Format Paths** 或 `odinsam-format-paths`，安装后重启。

### 手动安装

```bash
cd ComfyUI/custom_nodes
git clone https://github.com/odinsam/ComfyUI-FormatPaths.git FormatPaths
```

重启 ComfyUI / Comfy Desktop。

> 可选镜像：[Gitee](https://gitee.com/odinsam/ComfyUI-FormatPaths)  
> **Comfy Registry / Manager 的索引以 GitHub 仓库为准。**

## 使用

1. 添加节点：搜索 **多路径格式化 (OdinSam)** 或 **Format Paths**（分类 `OdinSam/FormatPaths`）
2. 将目录零件接到 `a`、`b`、`c`…（总目录、日期、批次号、景别等）
3. 在「模板 1」填写，例如 `{a}/{d}/{b}`
4. 需要第二路时点 **+ 输出**，填写「模板 2」，例如 `{a}/{d}/{c}`
5. 将 `path_1`、`path_2`… 接到各「保存图像」的 **文件名前缀**

补零序号示例：

```text
{a}/{c:04d}   →  定妆照/0001
```

## 错误行为

| 情况 | 行为 |
|------|------|
| 模板用了未接线的 `{x}` | 报错停跑 |
| 零件已接线但值为空 / 纯空白 | 报错停跑 |
| 当前路的模板为空 | 报错停跑 |
| 减少输出时该口仍有连线 | 拒绝减少，需先断开 |

## 发布到 Comfy Registry（维护者）

1. 将仓库推到 GitHub（与 `pyproject.toml` 中 `Repository` 一致）
2. 使用 Publisher `odinsam-cn` 登录 [Comfy Registry](https://registry.comfy.org)
3. 安装 [comfy-cli](https://docs.comfy.org/registry/publishing)
4. 在仓库根目录执行：

```bash
comfy node publish
```

按提示粘贴 API Key。每次发新版前先修改 `pyproject.toml` 里的 `version`。

## 目录结构

```text
FormatPaths/
├── __init__.py
├── nodes.py
├── web/format_paths.js
├── pyproject.toml
├── requirements.txt
├── LICENSE
├── README.md
├── README.zh-CN.md
└── .github/workflows/publish.yml   # Registry 发布（需配置 Secrets: REGISTRY_ACCESS_TOKEN）
```

## 许可

[MIT](LICENSE)
