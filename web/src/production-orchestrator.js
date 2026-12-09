/**
 * 7 阶标准受控生产流水线总控调度器 (Thin Barrel Facade)
 * 子模块分解于 web/src/orchestrator/：
 *  - stage-gates.js
 *  - stage-audit-runner.js
 *  - error-reporting.js
 *  - context2-assembler.js
 *  - stage-a-handoff.js
 *  - stage-b-runner.js
 */
export * from './orchestrator/stage-gates.js';
export * from './orchestrator/stage-audit-runner.js';
export * from './orchestrator/stage-b-runner.js';
export { isErrorLoggedToDb, getErrorDiagnosticsLogPath } from './orchestrator/error-reporting.js';
