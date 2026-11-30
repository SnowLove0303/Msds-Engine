# Proposal: Fix Web Blank-Page Crash & Align Web Studio with Latest MSDS-Engine

## 1. 原始需求与 1:1 RTM 对账
- **R1 (Web 端空白页加载故障修复)**: 解除浏览器端入口对 Node-only 模块（`msds-db.js` / `node:sqlite`, `node:fs`, `node:path`, `node:url`）的传递依赖，恢复 `vite` 开发模式与 `vite build` 生产构建，确保浏览器首屏正常渲染 `#app` 且零控制台阻断错误。
- **R2 (Web 端功能与最新后端引擎逻辑对齐)**:
  - 对齐动态企业预设体系（替代静态双主体残留，同步 `GET /api/msds/presets`、默认预设切换与新增/编辑/删除同步）。
  - 对齐模板列表与 Template Auto-Profiler（接入 `GET /api/msds/templates` 与 `POST /api/msds/templates/inspect`）。
  - 对齐两段式 Agent Context 2 门禁与通用机械审计（在 API 控制器与 Web 界面提供 Context 2 校对状态查看/确认放行入口，以及 Phase 5/6 全 16 节机械审计结果展示）。
  - 修复 `context-governor.js:144` 重复键构建告警。
- **R3 (Web 端全链路实测与可用性验收)**: 通过 `npm run build --prefix web`、静态浏览器导入边界守卫脚本、真实服务启动与浏览器实测（或无头 DOM/API 验证）确认页面渲染与核心接口畅通。
- **P1–P4 (前瞻性扩展)**: 同步落地 Context 2 校对面板（P1）、动态企业预设同步（P2）、机械审计结果面板（P3）及浏览器端 Node 依赖静态防线（P4）。
