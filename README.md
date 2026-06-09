# VibeKits

VibeKits 是一个开源桌面氛围工具箱。它想做的事情很简单：让每个人都能用轻量工具和挂件，打造属于自己的桌面氛围。

你可以把 VibeKits 理解成一个开放的桌面宿主：它负责安装、启用、暂停、卸载和运行挂件；挂件负责给桌面带来具体的氛围能力，比如飞过屏幕的一句话、角落里温和出现的提醒、贴在桌面上的便签、专注节奏、休息提示、桌面装饰、状态可视化，或者未来更多提升桌面氛围的小工具。

VibeKits 不是只服务某一个固定功能的应用，而是一个面向外部开发者开放的平台。任何人都可以用普通前端技术写一个挂件，通过 `manifest.json` 声明入口、权限、窗口和贡献槽位，再打包成 `.vibekits-widget.zip` 安装到宿主里。你也可以直接把想法交给 AI，让 AI 通过 VibeKits 的挂件创作 skill 帮你生成、修改、校验和打包各种氛围挂件。

这个项目适合两类人：

- 想拥有一个更有状态、更有陪伴感、更符合自己习惯的桌面的人。
- 想开发桌面氛围工具、办公微工具、提醒挂件、装饰挂件或互动挂件的人。

> 当前项目处于早期开发阶段。仓库已经包含桌面宿主、内置挂件、外部挂件示例、manifest 校验、打包工具和运行时 API，但公开发行包、插件市场和安全策略仍在持续完善。

## 现在可以做什么

- 运行一个 Tauri + React 桌面控制中心。
- 同步并安装应用内置挂件。
- 从本地文件夹或 `.vibekits-widget.zip` 导入第三方氛围挂件。
- 在挂件管理页启用、暂停、重载或卸载挂件。
- 让挂件贡献控制中心 UI：氛围卡片、Hero 区、设置区、导航页签和操作按钮。
- 让挂件打开透明、置顶、可点击或穿透的桌面 overlay 窗口，把氛围元素放到真实桌面上。
- 通过受限运行时使用 storage、settings、schedule、notification、overlay、window 和事件能力。
- 使用 CLI 初始化、校验、检查和打包挂件。
- 使用 AI + skill 从一句氛围想法开始生成可安装的挂件包。

## 产品方向

VibeKits 的核心方向是“使用氛围工具箱打造你自己的桌面氛围”。

未来它会支持更多类型的桌面氛围工具和挂件，例如：

- 工作节奏：喝水、站立、休息、专注、会议前提醒。
- 桌面陪伴：飞屏提示、轻量动效、心情状态、环境音或视觉氛围。
- 信息氛围：日程、天气、倒计时、目标进度、团队状态。
- 桌面组织：便签、临时清单、灵感片段、桌面快捷动作。
- 个性化装饰：主题化 overlay、动态小组件、可组合的桌面场景。

这些能力不必都由官方完成。VibeKits 更重要的价值，是提供一个开放协议和桌面运行时，让社区可以持续创造新的桌面氛围工具。

## AI 创作挂件

VibeKits 的开放协议天然适合 AI 协作。你可以告诉 AI 一个桌面氛围想法，例如：

- “帮我做一个下午三点自动飘过屏幕的咖啡提醒。”
- “做一个桌面角落的呼吸节奏挂件，带柔和动效和专注倒计时。”
- “做一个下班前 20 分钟出现的收尾清单。”
- “做一个根据心情切换颜色和提示语的小氛围组件。”

仓库提供了 `vibekits-widget-creator` skill，用来帮助 AI 理解 VibeKits 挂件契约，并完成从想法到安装包的流程：

- 创建 `module` 或 `iframe` 挂件包。
- 编写和调整 `manifest.json`。
- 实现 dashboard、settings、tab、overlay、background、action 等贡献。
- 正确声明 storage、settings、overlay、notification、schedule 等权限。
- 运行 validate、package、inspect，输出 `.vibekits-widget.zip`。
- 调试校验错误和挂件运行时问题。

相关 skill 文件在 `skills/vibekits-widget-creator/SKILL.md`。如果你在支持 skills 的 AI 编码环境中使用这个仓库，可以直接让 AI 使用该 skill 创建或改造氛围挂件。

## 内置氛围挂件

VibeKits 会随版本内置一组官方氛围挂件，用来展示平台能力，也方便用户开箱即用。内置挂件和第三方挂件走同一套安装、校验、渲染和权限链路，因此它们既是默认体验，也是外部开发者可以参考的实现样例。

内置挂件会随着产品方向持续调整，不建议在 README 中把某个版本的具体清单写死。当前版本请以应用内挂件中心、`preinstalled-widgets.json` 以及 `apps/desktop/src-tauri/resources/widgets/widget-catalog.json` 为准。

内置挂件源码在 `widgets/*`，打包后的资源会同步到 `apps/desktop/src-tauri/resources/widgets/`。

## 快速开始

### 环境要求

- Node.js 与 pnpm
- Rust 与 Tauri v2 所需的系统依赖

### 安装依赖

```bash
pnpm install
```

### 启动桌面应用

```bash
pnpm tauri:dev
```

这个命令会先构建内置挂件资源，再启动 Tauri 桌面宿主。真实桌面能力，例如系统托盘、通知、透明悬浮窗、置顶窗口、点击穿透和从本地路径安装挂件，都需要在 Tauri 应用中体验。

### 仅预览 Web 控制中心

```bash
pnpm dev
```

Web 预览适合快速调 UI，但它只运行控制中心和浏览器内 overlay 预览，不代表完整桌面行为。

### 构建与测试

```bash
pnpm build
pnpm test
pnpm tauri:build
```

## 安装第三方挂件

VibeKits 挂件可以是一个本地文件夹，也可以是一个 `.vibekits-widget.zip` 包。无论它是提醒工具、桌面装饰、便签工具还是其他氛围组件，包根目录都必须包含 `manifest.json`。

在桌面应用中：

1. 打开 `挂件` 页面。
2. 点击 `文件夹` 导入本地开发目录，或点击 `ZIP` 导入打包产物。
3. 在挂件卡片上查看权限、贡献槽位和来源。
4. 使用启用、暂停、重载、卸载按钮管理挂件。

内置挂件可以暂停，但不能从应用资源中卸载。

## 开发一个氛围挂件

你可以手写挂件，也可以让 AI 使用 `vibekits-widget-creator` skill 起草第一版，再由你调整视觉、文案和交互细节。

最小挂件包长这样：

```text
my-widget/
  manifest.json
  package.json
  README.md
  src/
    module.js
```

一个 `manifest.json` 示例：

```json
{
  "schemaVersion": 1,
  "id": "com.example.my-widget",
  "name": "My Widget",
  "version": "1.0.0",
  "description": "A small useful desktop widget.",
  "author": "Widget Author",
  "entry": "src/module.js",
  "icon": "sparkles",
  "permissions": ["storage", "settings", "overlay"],
  "defaultWindow": {
    "kind": "overlay",
    "width": 360,
    "height": 180,
    "position": "bottom-right",
    "transparent": true,
    "clickThrough": false
  },
  "settingsSchema": {},
  "surfaces": {
    "main": {
      "entry": "src/module.js",
      "renderer": "module"
    },
    "overlay": {
      "entry": "src/module.js",
      "renderer": "module"
    }
  },
  "contributions": [
    {
      "id": "dashboard",
      "slot": "dashboard.card",
      "label": "My Widget",
      "surface": "main",
      "icon": "sparkles"
    },
    {
      "id": "open-overlay",
      "slot": "widget.action",
      "label": "Open overlay",
      "surface": "overlay",
      "icon": "external-link"
    }
  ]
}
```

`module` 渲染器导出 `mount(context)`：

```js
export function mount(context) {
  const { container, runtime, surface } = context;

  const root = document.createElement("div");
  root.textContent = `Mounted ${surface.id}`;

  const button = document.createElement("button");
  button.textContent = "Open overlay";
  button.onclick = () => {
    runtime.overlay.open("overlay", {
      window: {
        width: 360,
        height: 180,
        transparent: true,
        clickThrough: false
      }
    });
  };

  container.replaceChildren(root, button);
  runtime.storage.set("lastMountedAt", new Date().toISOString());

  return () => container.replaceChildren();
}
```

挂件也可以使用 `iframe` 渲染器，适合简单 HTML 或需要更强页面隔离的场景。需要完整运行时对象时，优先使用 `module`。

## 挂件工具 CLI

仓库提供 `@vibekits/widget-tools`，用于创建、校验、打包和检查挂件。

在本仓库内使用：

```bash
pnpm widget validate examples/external-widgets/starter-module-js
pnpm widget package examples/external-widgets/starter-module-js --out dist/widgets
pnpm widget inspect dist/widgets/com.example.starter-module-js-1.0.0.vibekits-widget.zip
```

CLI 命令：

```text
vibekits-widget init <dir> --renderer module|iframe
vibekits-widget validate <package-or-manifest>
vibekits-widget package <package-dir> --out <dir>
vibekits-widget inspect <zip>
```

`package` 使用纯 Node.js zip 实现，不依赖系统 `zip` 或 `unzip`。

## 挂件能力模型

### 渲染器

- `module`：ES module，导出 `mount(context)` 或默认函数。推荐用于需要运行时 API 的挂件。
- `iframe`：HTML 文件。适合静态或自带隔离页面的挂件。

### 贡献槽位

挂件通过 `contributions` 把自己的 surface 放进宿主的通用槽位。这样一个氛围工具既可以出现在控制中心，也可以变成桌面 overlay，或者同时提供设置项和快捷动作：

- `background`：后台组件，例如周期任务。
- `dashboard.hero`：控制中心首页 Hero 区。
- `dashboard.card`：控制中心首页卡片。
- `settings.section`：设置页区域。
- `nav.tab`：侧边栏页签和页面内容。
- `overlay.route`：桌面 overlay 路由。
- `widget.action`：挂件管理页中的快捷操作。

### 权限

挂件必须声明自己使用的能力：

- `storage`：按挂件隔离的本地数据。
- `settings`：按挂件隔离的设置。
- `overlay`：打开、关闭桌面悬浮窗。
- `notification`：发送系统通知。
- `schedule`：注册周期任务。

运行时调用未声明的能力时，宿主应拒绝调用。

## 仓库结构

```text
apps/desktop                 Tauri 桌面宿主和 React 控制中心
packages/shared              manifest 类型、schema 和校验逻辑
packages/widget-sdk          挂件运行时协议和通用 SDK 类型
packages/widget-react        React 挂件辅助函数
packages/widget-tools        vibekits-widget CLI
widgets/*                    官方维护的内置挂件
examples/widgets             可安装的示例挂件
examples/external-widgets    独立第三方挂件 starter
docs                         架构、manifest、运行时和开发指南
skills/vibekits-widget-creator 面向 AI 的 VibeKits 挂件创作 skill
```

## 重要文档

- [外部挂件开发指南](docs/external-widget-development.md)
- [Manifest Schema v1](docs/widget-manifest-schema-v1.md)
- [Widget Runtime API v1](docs/widget-runtime-api-v1.md)
- [架构说明](docs/architecture.md)
- [预置挂件 zip 架构](docs/preinstalled-widget-zip-architecture.md)
- [统一挂件运行时](docs/unified-widget-runtime.md)
- [AI 挂件创作 Skill](skills/vibekits-widget-creator/SKILL.md)

## 开发脚本

```bash
pnpm install                         # 安装 monorepo 依赖
pnpm dev                             # 启动 Web 控制中心
pnpm tauri:dev                       # 启动完整桌面应用
pnpm build:preinstalled              # 构建预置挂件资源
pnpm build:web                       # 构建桌面端前端
pnpm build                           # 构建所有包
pnpm test                            # 运行测试
pnpm widget validate <path>          # 校验挂件
pnpm widget package <path> --out dir # 打包挂件
pnpm widget inspect <zip>            # 检查挂件 zip
pnpm tauri:build                     # 构建桌面安装包
```

## 贡献

欢迎围绕这些方向参与：

- 新的桌面氛围工具、挂件和更完整的挂件示例。
- 更强的 AI 挂件创作 skill，让用户可以从自然语言描述生成可安装挂件。
- manifest schema、运行时 API 和权限模型的改进。
- 桌面 overlay 窗口行为、系统通知、托盘和启动项体验。
- Widget CLI 的校验、打包、模板和诊断能力。
- 文档、教程和第三方开发者体验。

提交改动前建议运行：

```bash
pnpm build
pnpm test
```

## 许可证

许可证文件尚未加入仓库。对外使用、分发或二次开发前，请先补充并确认项目许可证。
