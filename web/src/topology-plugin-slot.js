/**
 * 纯 L2 插件化模板拓扑槽位管理器 (topology-plugin-slot.js)
 *
 * 严格遵循零原生 FS/DB 直连不变量：
 * 1. 默认接收内存 Buffer 或标准 StandardTopology 对象，纯浏览器/Node 无差别运行；
 * 2. 如需通过文件路径读写，必须由 L3/L4 调用方通过 { io: fs } 显式注入。
 */

import crypto from 'node:crypto';
import { recognizeTemplateTopology, buildTemplateProfile } from './template-topology-recognizer.js';

export function createTopologyPluginSlot(slotOptions = {}) {
  const defaultIo = slotOptions?.io || null;
  let state = {
    mounted: false,
    templateKey: null,
    sourceSha256: null,
    mountedAt: null,
    reuseCount: 0,
    topology: null,
    profile: null
  };

  const resolveBufferFromSource = (source, options = {}) => {
    if (Buffer.isBuffer(source)) return source;
    if (source instanceof Uint8Array) return Buffer.from(source);
    if (typeof source === 'string') {
      const io = options.io || defaultIo;
      if (!io || typeof io.readFileSync !== 'function') {
        throw new Error('[TOPOLOGY_SLOT_IO_REQUIRED] L2 topology slot requires Buffer input or injected { io: fs } for path access.');
      }
      const p = String(source || '');
      if (typeof io.existsSync === 'function' && !io.existsSync(p)) {
        return null;
      }
      return io.readFileSync(p);
    }
    return null;
  };

  return {
    isMounted() {
      return state.mounted;
    },

    getStatus() {
      return {
        mounted: state.mounted,
        templateKey: state.templateKey,
        sourceSha256: state.sourceSha256,
        mountedAt: state.mountedAt,
        reuseCount: state.reuseCount,
        sectionsCount: state.profile?.sectionsCount ?? 0
      };
    },

    async mountTemplate(templateSource, options = {}) {
      const buf = resolveBufferFromSource(templateSource, options);
      const sourceSha256 = buf ? crypto.createHash('sha256').update(buf).digest('hex') : null;
      const recognizeInput = buf || templateSource;

      const topology = await recognizeTemplateTopology(recognizeInput, options);
      const profile = buildTemplateProfile(topology);

      state = {
        mounted: true,
        templateKey: topology.templateKey,
        sourceSha256,
        mountedAt: new Date().toISOString(),
        reuseCount: 0,
        topology: Object.freeze(topology),
        profile: Object.freeze(profile)
      };

      return this.getStatus();
    },

    getMountedTopology() {
      if (!state.mounted || !state.topology) {
        throw new Error('[TOPOLOGY_SLOT_UNMOUNTED] 当前未载入任何用户模板，请先调用 mountTemplate()！');
      }
      state.reuseCount += 1;
      return state.topology;
    },

    getMountedProfile() {
      if (!state.mounted || !state.profile) {
        throw new Error('[TOPOLOGY_SLOT_UNMOUNTED] 当前未载入任何用户模板，请先调用 mountTemplate()！');
      }
      state.reuseCount += 1;
      return state.profile;
    },

    /**
     * 导出标准的、可重复使用的拓扑构建结果对象 (StandardTopology JSON)
     */
    exportTopologyBundle(outPath = null, options = {}) {
      if (!state.mounted || !state.profile) {
        throw new Error('[TOPOLOGY_SLOT_UNMOUNTED] 当前未载入任何用户模板，无法导出标准拓扑结果！');
      }
      const bundle = {
        schemaVersion: state.profile.schemaVersion || '2.0.0',
        kind: 'MsdsEngineStandardTopology',
        templateKey: state.templateKey,
        sourceSha256: state.sourceSha256,
        builtAt: state.mountedAt,
        docDefaults: state.profile.docDefaults,
        pageFormat: state.profile.pageFormat,
        typographyProfile: state.profile.typographyProfile,
        stylePrototypes: state.profile.stylePrototypes,
        headerFooterTopology: state.profile.headerFooterTopology,
        bodyFlow: state.profile.bodyFlow || null,
        sectionsCount: state.profile.sectionsCount,
        sections: state.profile.sections,
        completenessCheck: state.profile.completenessCheck || null,
        diagnostics: state.profile.diagnostics || []
      };
      if (outPath) {
        const io = options?.io || defaultIo;
        if (!io || typeof io.writeFileSync !== 'function') {
          throw new Error('[TOPOLOGY_SLOT_IO_REQUIRED] Exporting bundle to a file path requires injected { io: fs }.');
        }
        io.writeFileSync(String(outPath), JSON.stringify(bundle, null, 2) + '\n', 'utf8');
      }
      return bundle;
    },

    /**
     * 直接挂载已导出的标准拓扑 JSON（无需重复解析 DOCX，支持一次构建多次复用）
     */
    mountTopologyBundle(bundleOrPath, options = {}) {
      let bundle = bundleOrPath;
      if (typeof bundleOrPath === 'string') {
        const io = options?.io || defaultIo;
        if (!io || typeof io.readFileSync !== 'function') {
          throw new Error('[TOPOLOGY_SLOT_IO_REQUIRED] Mounting bundle from a file path requires injected { io: fs }.');
        }
        bundle = JSON.parse(io.readFileSync(String(bundleOrPath), 'utf8'));
      }
      if (!bundle || bundle.kind !== 'MsdsEngineStandardTopology' || !Array.isArray(bundle.sections)) {
        throw new Error('[TOPOLOGY_BUNDLE_INVALID] 非法的 StandardTopology JSON 对象！');
      }
      state = {
        mounted: true,
        templateKey: bundle.templateKey || 'CACHED_TOPOLOGY',
        sourceSha256: bundle.sourceSha256 || null,
        mountedAt: bundle.builtAt || new Date().toISOString(),
        reuseCount: 0,
        topology: Object.freeze(bundle),
        profile: Object.freeze(bundle)
      };
      return this.getStatus();
    },

    unmountTemplate() {
      state = {
        mounted: false,
        templateKey: null,
        sourceSha256: null,
        mountedAt: null,
        reuseCount: 0,
        topology: null,
        profile: null
      };
      return this.getStatus();
    },

    resetToDefault() {
      return this.unmountTemplate();
    }
  };
}

// 默认全局单槽位实例（初始绝对未载入任何用户数据）
export const defaultTopologySlot = createTopologyPluginSlot();
