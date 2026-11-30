<div align="center">
  <h1>Format Paths</h1>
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
    ComfyUI custom node that extends <b>Format Text</b> into
    <b>multiple directory / filename-prefix outputs</b>.
  </p>
  <p>
    Wire parts <code>a</code>–<code>z</code>, write one template per output
    (e.g. <code>{a}/{d}/{b}</code>), then connect each <code>path_N</code>
    to Save Image <b>filename_prefix</b>.
  </p>
  <p>
    <b>Node:</b> <code>FormatPaths</code> /
    Format Paths / 多路径格式化 (OdinSam)<br>
    <b>Category:</b> <code>OdinSam/FormatPaths</code> ·
    <b>Registry:</b> <code>odinsam-format-paths</code>
  </p>
  <p>
    <img
      alt="Format Paths (OdinSam) node"
      src="docs/images/format-paths-node.png"
      width="420"
    />
  </p>
</div>

## Features

- Part inputs grow like outputs: start with **`a` only**; connect `a` to reveal `b`, and so on up to `z`
- Default **one** output; use **+ 输出** / **- 输出** to add or remove paths (max **16**)
- One template field per active output
- Python `str.format` style templates, including specs like `{c:04d}`
- **Fails fast** when a template references a missing or empty part
- Optional **OdinSamKit**: link-chain inputs, dynamic outputs, `UpstreamTitle(a)` labels, collapsible sections

## OdinSamKit compatibility

**Business logic does not require KIT.** Without it the node still loads and formats paths (UI falls back to a crowded socket list).

Dynamic UI (link-chain / `+/-` / template count / upstream-title labels / sections) is driven by an embedded DESCRIPTION config and needs:

| Item | Requirement |
|------|-------------|
| **Minimum KIT version** | **OdinSamKit ≥ 0.2.8** |
| Check | Browser console: `window.OdinSamKit.version` |
| Relationship | **Weak / optional enhancement** — runs without KIT; full UI only with KIT |

KIT older than `0.2.8` may lack section∩countSync, link-chain section collapse, and height-preserving resize. Please upgrade KIT.

## Example

Parts:

| Part | Value |
|------|--------|
| `a` | `makeup` |
| `d` | `2026-11-29` |
| `b` | `wide` |
| `c` | `close` |

Templates:

```text
path_1 → {a}/{d}/{b}
path_2 → {a}/{d}/{c}
```

Results:

```text
makeup/2026-11-29/wide
makeup/2026-11-29/close
```

## Install

### ComfyUI-Manager (after Registry publish)

Search for **Format Paths** or `odinsam-format-paths`, then install and restart.

### Manual

```bash
cd ComfyUI/custom_nodes
git clone https://github.com/odinsam/ComfyUI-FormatPaths.git FormatPaths
```

Restart ComfyUI / Comfy Desktop.

> Mirror (optional): [Gitee](https://gitee.com/odinsam/ComfyUI-FormatPaths)  
> **Comfy Registry / Manager indexing uses the GitHub repository.**

## Usage

1. Add the node: search **Format Paths** or **多路径格式化 (OdinSam)** (category `OdinSam/FormatPaths`)
2. Wire directory parts into `a`, `b`, `c`, … (project name, date, batch id, shot type, …)
3. Set **template 1**, e.g. `{a}/{d}/{b}`
4. Click **+ 输出** for another path; set **template 2**, e.g. `{a}/{d}/{c}`
5. Connect `path_1`, `path_2`, … to each Save Image **filename_prefix**

Zero-padded counters:

```text
{a}/{c:04d}   →  makeup/0001
```

## Error behavior

| Case | Behavior |
|------|----------|
| Template uses unwired `{x}` | Error, stop |
| Wired part is empty / whitespace-only | Error, stop |
| Active path template is empty | Error, stop |
| Removing an output that still has links | Blocked until you disconnect |

## Publish to Comfy Registry (maintainers)

1. Push this repo to GitHub (`pyproject.toml` → `Repository`)
2. Sign in at [Comfy Registry](https://registry.comfy.org) as publisher `odinsam-cn`
3. Install [comfy-cli](https://docs.comfy.org/registry/publishing)
4. From the repo root:

```bash
comfy node publish
```

Paste your Registry API key when prompted. Bump `version` in `pyproject.toml` before each new release.

## Project layout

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
└── .github/workflows/publish.yml   # Comfy Registry publish (needs REGISTRY_ACCESS_TOKEN secret)
```

## License

[MIT](LICENSE)
