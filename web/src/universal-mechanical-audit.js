/**
 * 统一通用机械审计外观入口 (universal-mechanical-audit.js)
 * 职责：聚合重导出 web/src/audit/* 内聚子模块，保持全部公开契约向后兼容（< 2 KB 轻量门面）。
 */

export {
  resolveConnectedUserPolicy,
  detectTopologyPolicyConflicts,
  auditWorkflowStageCompliance,
  auditSourceContextCoverage,
  auditTopologyParameterConformance
} from './audit/mechanical-param-audit.js';

export {
  auditContentClassificationConformance
} from './audit/classification-conformance-audit.js';

export {
  auditStructureAndLayoutHealth,
  auditDeliverableFingerprintsAndRoles,
  auditPdfDeliverables,
  applyStructuralOutputGuards
} from './audit/layout-health-audit.js';

export {
  auditDocxFilesWithTopology,
  formatUniversalAuditReportMarkdown,
  writeUniversalAuditReportFiles,
  generateUniversalAuditReport
} from './audit/audit-report-writer.js';
