# MSDS-Engine (化学品安全技术说明书通用智能处理引擎)

[![Version](https://img.shields.io/badge/version-V3.0-emerald.svg)](https://github.com/SnowLove0303/Msds-Engine)
[![Architecture](https://img.shields.io/badge/architecture-L0--L4%20Zero--Hardcoding-blue.svg)](#)
[![Platform](https://img.shields.io/badge/platform-Browser%20%7C%20Node.js%20%7C%20Docker-green.svg)](#)

> **MSDS-Engine v3.0** 是面向化学品安全技术说明书（MSDS / SDS）的**纯本地、零硬编码、参数化拓扑驱动**智能文档处理引擎。通过 **L0–L4 分层架构** 将通用文档算法与用户业务策略彻底解耦，提供 Web 工作台、REST API、MCP 原子工具网关与标准化 Agent 两段式生产/审计流程包。

---

## 🌟 v3.0 核心架构与特性

- **L0–L4 正交分层与零硬编码内核**：
  - **L1（用户数据策略层）**：企业主体预设、产出物命名格式、翻译记忆（TM）、标签映射、排版策略（`web/data/user_config.db`）、领域包（`web/src/packs/`）与法定免检白名单（`web/src/audit/legal-invariants-oracle.json`）。所有业务字面量与特异规则均收敛于 L1。
  - **L2（通用引擎内核）**：纯算法与拓扑原语层（`recognition-engine.js`、`template-topology-recognizer.js`、`template-editor.js`、`universal-editor-primitives.js`、`pdf-converter.js`、`production-orchestrator.js`），零业务字面量、零固定章节/模板魔数，全部排版几何参数从目标母版动态提取（`TemplateProfile` / `EffectiveTopology`）。
  - **L3（ACL 防腐适配层）**：`context-governor.js`、`msds-source-semantic-adapter.js`、`msds-handoff.js` 负责异构脏输入清洗与结构归一化。
  - **L4（交互与标准流程包）**：Vite Web 工作台、REST API、MCP 服务与 [标准流程包 (MSDS_Studio_Agent_Test_Kit)](./体系交接文档/MSDS_Studio_Agent_Test_Kit/README_FOR_AGENT.md)。
- **9 层模板拓扑自发现与按角色投影**：自动从目标母版提取网格列宽（`tblGrid`）、边框、段落样式、角色字阶、按角色行高（`trHeight`）与垂直对齐（`vAlign`），写入前自动清零母版示范值格。
- **Agent-in-the-Loop 两段式生产与三任务全量审计**：
  - 通过 `run_standard_production.mjs` 执行 `--prepareOnly` → Agent 逐节校对 Context 2 → `--approveContext2` 两段式门禁；
  - 产出过程仅允许调整 Context 2 内容与分类，严禁篡改源码；
  - 通过 `run_three_task_audit_prep.mjs` + `AUDIT_REPORT_TEMPLATES.md` + `--verifyAuditReports` 完成内容审计、拓扑审计、综合终审及 `lint:audit` 反假报错门禁。
- **高保真受控 PDF 转换**：由 `web/src/pdf-converter.js` 统一调度，优先使用本机 Word/WPS COM，无 COM 环境下自动走内置 `normalizeDocxForLibreOfficePdf` 标准化 LibreOffice 通道（单元格垂直留白与 `vAlign` 兜底），避免文本贴边与跨页撕裂。

---

## 📁 目录结构

```text
.
├─ web/                                            # 核心 Web 与 Node.js 引擎工程
│  ├─ src/
│  │  ├─ recognition-engine.js                     # L2 无损通用物理识别引擎
│  │  ├─ template-topology-recognizer.js           # L2 9层模板拓扑自发现引擎
│  │  ├─ topology-classification-schema.js         # L2 通用角色分类 Schema
│  │  ├─ topology-matcher.js & topology-plugin-slot.js
│  │  ├─ template-editor.js & universal-editor-primitives.js # L2 通用编辑器与几何原语
│  │  ├─ context-universal-governor.js             # L2 通用治理器
│  │  ├─ pdf-converter.js                          # L2/L3 受控 PDF 转换与标准化
│  │  ├─ production-orchestrator.js                # L2 标准化生产编排器
│  │  ├─ universal-mechanical-audit.js & audit-planner.js
│  │  ├─ user-config-db.js                         # L1 SQLite 用户策略数据访问
│  │  ├─ audit/legal-invariants-oracle.json        # L1 法定免检与合法改写白名单
│  │  ├─ packs/                                    # L1 可插拔领域配置包
│  │  ├─ msds-api-controller.js & api-server.mjs   # L4 REST API 控制器与无头服务
│  │  ├─ mcp-server.js                             # L4 10 大原子 MCP 工具服务
│  │  └─ main.js & render-utils.js                 # L4 Web 工作台前端
│  ├─ public/templates/                            # 官方基准母版库
│  ├─ scripts/                                     # 静态门禁、MCP 网关与审计脚本
│  └─ tests/                                       # 自动化回归与架构不变量测试
├─ 体系交接文档/MSDS_Studio_Agent_Test_Kit/        # 新 Agent 唯一标准流程包 (Zero-Hardcoding)
│  ├─ README_FOR_AGENT.md                          # L1+L2 协同作业指南与唯一入口手册
│  ├─ AUDIT_REPORT_TEMPLATES.md                    # 三任务审计报告标准模板
│  ├─ skill/SKILL.md                               # 与 .agents/skills/msds-studio/SKILL.md 同步
│  ├─ run_standard_production.mjs                  # 两段式生产与 --verifyAuditReports 门禁
│  └─ run_three_task_audit_prep.mjs                # Context 3 与通用拓扑审计前置采集器
├─ openspec/                                       # OpenSpec 规范与变更归档
├─ docs/                                           # 架构文档、认知审计手册与规范
└─ .agents/skills/                                 # Agent Skills（msds-studio, context2 等）
```

---

## 🚀 快速启动

### 1. 安装依赖与启动 Web 工作台
```powershell
cd web
npm install
npm run dev -- --host 127.0.0.1
```
访问 [`http://127.0.0.1:5173/`](http://127.0.0.1:5173/)（内置 `/api/msds/*` REST API）。

### 2. 启动独立无头 Agent API 服务
```powershell
cd web
npm run api
```
监听地址：[`http://127.0.0.1:5174/api/msds`](http://127.0.0.1:5174/api/msds)。

### 3. Agent 标准流程包入口（推荐）
```powershell
cd 体系交接文档/MSDS_Studio_Agent_Test_Kit

# 查询 L1 策略层预设与命名模板
node run_standard_production.mjs --listPresets
node run_standard_production.mjs --listNamingPatterns

# 阶段 A：导出 Context 1 & Context 2 校对包
node run_standard_production.mjs --source="<SOURCE_DOCX>" --documentId="<DOC_ID>" --targetDir="<OUT_DIR>" --confirmRequirements --presets="<PRESET_IDS>" --formats="docx,pdf" --languages="zh,en" --prepareOnly

# 阶段 B：Agent 逐节校对 Context 2 后批准导出
node run_standard_production.mjs --source="<SOURCE_DOCX>" --documentId="<DOC_ID>" --targetDir="<OUT_DIR>" --confirmRequirements --presets="<PRESET_IDS>" --formats="docx,pdf" --languages="zh,en" --approveContext2 --translations="<OUT_DIR>/<DOC_ID>_context2_translations.json"

# 终审解锁：校验三任务审计报告与反假报错门禁
node run_standard_production.mjs --verifyAuditReports --model="<DOC_ID>" --targetDir="<OUT_DIR>"
```
详细规范请参阅 [README_FOR_AGENT.md](./体系交接文档/MSDS_Studio_Agent_Test_Kit/README_FOR_AGENT.md)。

---

## 📡 核心 REST API 端点

| 端点 | 方法 | 说明 |
| :--- | :---: | :--- |
| `/api/msds/health` | `GET` | 服务健康检查与 PDF 运行时状态 |
| `/api/msds/presets` | `GET` / `POST` | 查询或管理 L1 企业主体预设 |
| `/api/msds/naming-patterns` | `GET` / `POST` | 查询或管理 L1 可复用命名格式预设 |
| `/api/msds/user-governance-context` | `GET` | 获取 L1 Context 2 用户策略、标签映射与翻译记忆 |
| `/api/msds/templates` | `GET` | 动态列出可用母版列表 |
| `/api/msds/import` | `POST` | 导入源文档并创建会话 |
| `/api/msds/recognition` | `GET` | 获取结构化抽取事实 |
| `/api/msds/match` | `POST` | 执行匹配与拓扑对齐 |
| `/api/msds/pipeline/generate-eight` | `POST` | 触发标准流水线导出 |

---

## 🧪 质量门禁与自动化测试

```powershell
# 1. L2 零硬编码静态架构门禁 + 反假报错 Oracle 自测
npm run lint

# 2. 基础冒烟与核心分层/通用回归测试
cd web
npm run test:smoke
node tests/test_l2_purification_parity_and_heterogeneous.mjs
node tests/test_l3_l1_externalization_parity_and_heterogeneous.mjs
node tests/test_l4_config_and_typography_fallback.mjs
node tests/test_pdf_source_normalization.mjs
node tests/test_kit_runner_ioc_and_batch.mjs

# 3. 生产构建校验
npm run build
```

---

## 🐳 Docker 部署

```powershell
# 首次同步本地核心字体到构建目录
powershell -ExecutionPolicy Bypass -File scripts/sync-build-fonts.ps1

# 构建并启动容器 (Node + LibreOffice + 字体映射)
docker compose build
docker compose up -d
```

---

## 📄 许可声明

本项目基于企业内部授权与开源协议规范维护，详见仓库根目录配置。
