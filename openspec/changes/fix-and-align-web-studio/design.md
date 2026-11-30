# Design: Browser-Safe Shared Matching & Web Studio Engine Alignment

## 1. 根因拓扑与架构边界
```text
Browser (main.js)
  ├── docx-engine.js (pure JS / JSZip / DOMParser)
  ├── render-utils.js (pure JS)
  ├── smart-matching.js  <-- [FIX] Remove static `import { getBenchmarkSpecsByCategory } from './msds-db.js'`
  │     └── registerBenchmarkProvider(fn)  (no-op default in browser; bound by Node server/pipeline)
  ├── annotation-engine.js -> msds-handoff.js (pure JS)
  └── version.js

Node Server / CLI (msds-api-controller.js, pipeline-engine.js, production-orchestrator.js)
  ├── registers `getBenchmarkSpecsByCategory` into `smart-matching.js` on startup
  ├── exposes `/api/msds/production/context2` & `/api/msds/audit/mechanical`
  └── serves `web/dist` or Vite dev middleware
```

## 2. 关键设计决策
1. **Browser/Node 物理隔离 (`smart-matching.js`)**:
   - 移除第 1 行静态 `import { getBenchmarkSpecsByCategory } from './msds-db.js'`。
   - 新增 `let benchmarkProvider = null; export function registerBenchmarkProvider(fn) { benchmarkProvider = fn; }`。
   - `harmonizeWithBenchmarkDatabase` 优先使用显式传入的 `options.benchmark` 或 `benchmarkProvider(categoryCode)`，在纯浏览器环境下安全降级跳过而不崩溃。
   - 在 `msds-api-controller.js` 与 `pipeline-engine.js` 初始化时调用 `registerBenchmarkProvider(getBenchmarkSpecsByCategory)`，确保后端/CLI 行为 100% 不变。
2. **`context-governor.js` 重复键清理**:
   - 清理 `context-governor.js:144` 与第 111 行重复的 `'没有明显的已知作用或严重危险。'` 键，消除 Vite/esbuild 构建告警。
3. **Web 端同步最新引擎能力 (`main.js` + `msds-api-controller.js`)**:
   - 模板列表：启动时请求 `GET /api/msds/templates`，动态填充内置与 `public/templates/custom/` 自定义模板；保留 `TEMPLATE_OPTIONS` 作为离线兜底。
   - 动态企业预设：确保预设弹窗的新增、编辑、删除与设为默认双向同步 `/api/msds/presets*`。
   - 两段式 Context 2 与机械审计看板：在 `msds-api-controller.js` 新增 `/api/msds/production/context2`（GET 读取 / POST 确认校对生成 `approved_context_2`）和 `/api/msds/audit/mechanical`（POST 执行 `auditPhase5DocxFiles` / `auditPhase6PdfFiles` 并返回结构化门禁报告）；在 `main.js` 增加对应轻量入口与状态展示卡片。
4. **静态防线 (`web/scripts/check-browser-boundary.mjs`)**:
   - 新增从 `web/src/main.js` 出发的静态 import 图遍历脚本，若任何可达模块引入 `node:*` 或 `msds-db.js` 则直接退出码 `1`，纳入 `npm run lint --prefix web`。
