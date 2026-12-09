/**
 * L2 通用内容治理与双向审校内核 (Thin Barrel Facade)
 * 子模块分解于 web/src/governance/：
 *  - unit-rule-ops.js
 *  - content-role-policy.js
 *  - outline-normalizer.js
 *  - agent-review-validator.js
 *  - governance-policy-engine.js
 */
export * from './governance/unit-rule-ops.js';
export * from './governance/content-role-policy.js';
export * from './governance/outline-normalizer.js';
export * from './governance/agent-review-validator.js';
export * from './governance/governance-policy-engine.js';
