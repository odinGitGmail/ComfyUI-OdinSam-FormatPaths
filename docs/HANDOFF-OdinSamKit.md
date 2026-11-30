# OdinSamKit 修改请求（来自 FormatPaths）

> 请在 **OdinSamKit** 仓库实施；**不要**改 FormatPaths 业务逻辑。  
> 建议标签：`[实施模式]`  
> 对接节点：`FormatPaths` / 多路径格式化（弱依赖本 KIT）  
> 相关版本：当前使用 **OdinSamKit ≥ 0.2.1**

---

## 背景

FormatPaths 已把动态 UI 全部交给 KIT（`linkChains` / `countSync` / `countButtons` / `sections` / `labelFrom: upstreamTitle`）。  
自测时发现：点 **+ 输出 / - 输出** 后节点高度被重置，分区标题与模板控件错位、中间出现大块空白。

FormatPaths 侧已做临时规避（见文末）；下列问题需要 **KIT 根治**。

---

## 修改项 1（优先）：`refreshNodeSize` 不要打掉用户高度

**文件：** `web/core/widget_utils.js` → `refreshNodeSize`

**现状（问题代码语义）：**

- `width = max(当前宽, computed宽)` —— 宽度大致能保住  
- `height = max(80, computed高)` —— **忽略用户当前高度**，每次动态刷新都缩回「内容计算高度」

**触发路径：**

`+/-` → `ensureCountButtons` callback → `refreshDynamic` / `refreshKit` → `refreshNodeSize`

**期望：**

1. 高度至少：`max(当前 node.size[1], 内容所需高度)`，避免用户拉高后被重置。  
2. 若内容变矮（例如 - 输出），允许缩到「内容所需」，但不要无故跳回「首次创建时的原始默认高」那种观感。  
3. 刷新后不应导致分区标题与控件之间出现大块空洞、控件错位。

**验收：**

1. 手动拉高 Dynamic Demo 或 FormatPaths 节点。  
2. 连续点 **+ 输出** / **- 输出**。  
3. 节点高度不被打回默认；内部控件不出现明显悬空/错位。

---

## 修改项 2：分区展开 vs `countSync` 控件显隐

**文件：** `web/sections/section_controller.js`（及 `web/core/apply_kit.js` 刷新顺序）

**现状：**

- `countSync` 按 `path_count` hide 了多余 `template_N`  
- 分区未折叠时，`refreshNodeUi` 对 `sections.widgets` 内控件一律 `visible=true`  
- 结果：16 个模板又全部露出来

**期望：**

分区成员若已被 `countSync`（或 `visibility`）纳入「按规则显隐」，展开时应为：

```text
显示 = 分区未折叠 ∩ count/规则允许
```

而不是「未折叠 ⇒ 分区内全部强制显示」。

**验收：**

- `path_count=1` 时只见 1 个 template；`+` 后模板与 `path_N` 同步增加。  
- 即使 `template_*` 写在某个 `sections.widgets` 里，也不会一次全开。

---

## 修改项 3：`countButtons` 显示名

**文件：** `web/dynamic/count_buttons.js`

**现状：**

`addWidget(plusLabel)` 后把 `w.name` 设为 `osk_plus_*`，部分前端把 **name** 画成按钮文案 → 出现 `osk_plus_path_count`。

**期望：**

界面稳定显示 `plusLabel` / `minusLabel`；内部 name 可继续用 `osk_plus_*`（或保证 `label` 优先于 name 显示）。

**验收：**

按钮可见文案为配置的 `+ 输出` / `- 输出`（或 Demo 的 `+ out` / `- out`），而不是内部 id。

---

## 修改项 4：仅有 inputs、无 widgets 的分区标题位置

**文件：** `web/sections/section_controller.js`（标题锚点逻辑）

**现状：**

没有 widgets 锚点时，分区标题插到控件列表末尾 → FormatPaths「零件」曾沉底。

**期望：**

无 widgets 时标题仍有合理默认位置（例如控件区顶部）；或在 README 明确要求业务侧提供锚点 widget。

---

## FormatPaths 侧已做的临时规避（供你对照，无需你改那边）

为减轻症状，FormatPaths 当前配置：

- **`sections` 整段清空**（零件 / 模板分区都先关掉）  
- 按钮使用可读的 `plusName` / `minusName`（躲修改项 3）  
- 动态口 / `+/-` / 模板路数仍走 `linkChains` + `countSync` + `countButtons`

### 补充现象（请一并修）

用「隐藏的 `path_count`」当「零件」分区唯一 widget 时：

- 箭头可切换 ▼ / ▶，但分区主体是空的（控件已被 `hideWatch` 藏掉）  
- 用户观感：**下拉箭头根本没收起来**（空壳 + 输入口 hide 失败时 a–z 仍在）  
- 结论：分区折叠若依赖 `input.hidden` / 对已 hide 的锚点控件，在现行 Comfy 前端不可靠；链式口场景应有明确策略（或文档禁止把已隐藏控件当分区唯一成员）

等你完成修改项 1–2、以及输入口折叠可靠后，FormatPaths 再加回 `sections`。

---

## 完成后请回复

1. 改了哪些文件  
2. 版本号是否 bump（建议补丁，如 `0.2.2`）  
3. FormatPaths 是否可以把 `template_*` 加回 `sections`（是/否）
