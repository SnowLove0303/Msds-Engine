# OpenSpec Proposal: 生产全封闭冻结与受保护程序对象清单体系 (Production Freeze & Protected Objects Lockdown)

- **Change ID**: `2026-11-27-production-freeze-lockdown`
- **Status**: Proposed (Gate 2 Pending User Approval)
- **Author**: Antigravity (Coordinator)
- **Date**: 2026-11-27

---

## 1. 原始需求与 1:1 需求物理对账矩阵 (RTM)

> **用户原始指令（逐字冻结）**：
> “对当前整套系统的流程进行全封闭，禁止产出过程中遇到问题时修改底层（包括拓扑和审计规则等），目前这套体系足够支持对MSDS 的标准化产出进行处理，增加限制：禁止为了完成一次任务产出改动任何系统底层，必须构建禁止改动的程序对象清单，任何工作流，必须使用标准七流程去做，如果遇到实在无法解决的问题，必须先详细将各个问题进行详细描述后向用户汇报，由用户根据实际情况来判断改动对象；（加进整个项目体系里）”

| 需求编号 | 需求描述 | OpenSpec 落点 | 验收充要条件 |
| :--- | :--- | :--- | :--- |
| **REQ-1** | 生产过程全封闭冻结，禁止为了完成一次任务产出而修改任何系统底层（含引擎、拓扑、审计规则、模板） | `specs/production-freeze-lockdown/spec.md` §1、`AGENTS.md`、`PROJECT_CONSTITUTION.md` | 4 份核心治理文档全部写入冻结条款；`npm run lint:freeze` 接入 `npm run lint` |
| **REQ-2** | 构建明确的《禁止改动的程序对象清单》 | `FROZEN_PROGRAM_OBJECTS.json`、`MAINTENANCE_GUIDE.md`、`README_FOR_AGENT.md` | 覆盖 `web/src/*`、`Test_Kit`、`web/scripts/*` 核心审计与 Lint、锁定母版等全量受保护对象及 SHA-256 指纹 |
| **REQ-3** | 任何工作流必须强制使用标准七流程（`run_standard_production.mjs` 两段式 + `production-orchestrator.js`） | `specs/production-freeze-lockdown/spec.md` §3、`AGENTS.md`、`README_FOR_AGENT.md` | 明确唯一合法入口，严禁绕道直改或私写分步脚本 |
| **REQ-4** | 遇到无法解决的问题时立即停机，详细描述各问题并向用户汇报，由用户判断改动对象 | `specs/production-freeze-lockdown/spec.md` §4、`MAINTENANCE_GUIDE.md`、`README_FOR_AGENT.md` | 固化《生产阻塞详细故障报告》标准结构（含原位事实、阶段、错误编码） |
| **REQ-5** | 将以上全套规则完整融入整个项目体系 | `AGENTS.md`、`PROJECT_CONSTITUTION.md`、`MAINTENANCE_GUIDE.md`、`README_FOR_AGENT.md` | 全项目所有入口文档与交接文档口径 100% 一致 |
| **EXT-1** | 机器可校验的 SHA-256 锁定清单与校验脚本（`verify_frozen_objects.mjs`） | `FROZEN_PROGRAM_OBJECTS.json`、`web/scripts/verify_frozen_objects.mjs`、`web/package.json` | `node web/scripts/verify_frozen_objects.mjs` 与 `npm run lint --prefix web` 真实退出码 `0` |
| **EXT-2** | 阻塞汇报与 `msds_optimization_corpus.db` (`error_taxonomy`) 联动 | `MAINTENANCE_GUIDE.md`、`README_FOR_AGENT.md` | 故障报告模板强制引用 `ERR-CLS-*` / `ERR-SYM-*` / `ERR-TOPO-*` / `ERR-AUD-*` 编码并留存样本线索 |

---

## 2. 双清单声明 (Dual-Checklist Gate)

### A. 拟变范围清单 (Planned Changes)
1. `[New Manifest]` `FROZEN_PROGRAM_OBJECTS.json` — 项目根目录受保护程序对象全量清单与 SHA-256 冻结指纹真源。
2. `[New Verifier]` `web/scripts/verify_frozen_objects.mjs` — 受保护对象完整性校验脚本（支持校验模式与用户授权后 `--update-manifest`）。
3. `[Config Update]` `web/package.json` — 新增 `"lint:freeze": "node scripts/verify_frozen_objects.mjs"` 并串联至 `"lint"`。
4. `[Governance Docs]` `AGENTS.md` — 写入【全封闭生产冻结与受保护程序对象清单】及【阻塞停机汇报协议】。
5. `[Governance Docs]` `PROJECT_CONSTITUTION.md` — 将生产全封闭冻结、标准七流程唯一性与阻塞用户裁决权上升为宪法级不变量。
6. `[Governance Docs]` `MAINTENANCE_GUIDE.md` — 新增《禁止改动的程序对象清单》索引、SHA-256 校验指引与《生产阻塞详细故障报告》标准模板（联动 `error_taxonomy`）。
7. `[Governance Docs]` `体系交接文档/MSDS_Studio_Agent_Test_Kit/README_FOR_AGENT.md` — 强化生产/审计 Agent 冻结红线与阻塞停机汇报 SOP。
8. `[Ledger]` `CHANGELOG.md` — 登记本次全封闭冻结体系升级记录。

### B. 保持现状承诺清单 (Leave-as-is Commitments)
1. **绝对不改动任何核心业务引擎代码**：`web/src/*.js`、`web/src/*.mjs`、`web/src/*.json`（包含识别、Context 2 治理、匹配、排版、编辑器、审计、MCP 服务、语料库模块）保持 100% 原样。
2. **绝对不改动任何标准产出脚本与模板**：`体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs`、`run_three_task_audit_prep.mjs`、`presets/company_presets.json`、`skill/SKILL.md` 及所有 `.docx` 母版保持 100% 原样。
3. **绝对不改动现有审计/Lint 脚本与回归语料库**：`web/scripts/lint_*.mjs`、`audit_*.mjs`、`run_corpus_regression.mjs`、`web/data/msds_optimization_corpus.db` 保持 100% 原样。
4. **绝对不改动训练材料与历史归档目录**：`算法训练材料/TDS MSDS 重写版`、`算法训练材料/源文件材料`、`_archive/` 保持 100% 原样。
