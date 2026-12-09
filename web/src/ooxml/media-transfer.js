import { W_NS, R_NS } from './xml-dom-utils.js';

function readDrawingExtent(drawingNode, fallbackExtent = null) {
  const extNode = drawingNode?.getElementsByTagNameNS?.('*', 'extent')?.[0];
  if (extNode) {
    const cx = Number(extNode.getAttribute('cx'));
    const cy = Number(extNode.getAttribute('cy'));
    if (Number.isFinite(cx) && cx > 0 && Number.isFinite(cy) && cy > 0) {
      return { cx, cy };
    }
  }
  return fallbackExtent ? { ...fallbackExtent } : null;
}

function cloneDrawingIntoParagraph(srcEng, tgtEng, srcDrawingNode, targetParagraph, { overrideImageBytes = null, overrideExt = null, mediaPrefix = 'image_', defaultExtent = null, index = 0 } = {}) {
  const blip = srcDrawingNode.getElementsByTagNameNS('*', 'blip')[0];
  if (!blip) return null;
  const embedId = blip.getAttribute('r:embed') || blip.getAttributeNS(R_NS, 'embed') || blip.getAttribute('ns1:embed');
  if (!embedId) return null;

  const rel = srcEng.relationshipMap?.get(embedId) || 'media/image1.png';
  const targetPath = rel.startsWith('word/') ? rel : `word/${rel.replace(/^\//, '')}`;
  const imgBytes = overrideImageBytes || srcEng.mediaFiles?.get(targetPath);
  if (!imgBytes) return null;

  const ext = overrideExt || targetPath.split('.').pop() || 'png';
  const relsText = tgtEng.relsText || '';
  const rIdNums = [...relsText.matchAll(/Id=["']rId(\d+)["']/g)].map((m) => parseInt(m[1], 10));
  const maxRId = Math.max(0, ...rIdNums);
  const newRId = `rId${maxRId + 10 + index}`;
  const prefix = String(mediaPrefix || 'image_').replace(/[^A-Za-z0-9_-]/g, '');
  const newMediaPath = `word/media/${prefix}${Date.now()}_${index}.${ext}`;
  const newRelTarget = `media/${newMediaPath.split('/').pop()}`;

  if (!tgtEng.mediaFiles) tgtEng.mediaFiles = new Map();
  tgtEng.mediaFiles.set(newMediaPath, imgBytes);
  tgtEng.zip?.file(newMediaPath, imgBytes);
  tgtEng.relationshipMap?.set(newRId, newRelTarget);

  const newRelTag = `<Relationship Id="${newRId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${newRelTarget}"/>`;
  tgtEng.relsText = relsText.includes('</Relationships>')
    ? relsText.replace('</Relationships>', `${newRelTag}</Relationships>`)
    : `${relsText}\r\n${newRelTag}`;

  const clonedDrawing = targetParagraph.ownerDocument.importNode(srcDrawingNode, true);
  const clonedBlip = clonedDrawing.getElementsByTagNameNS('*', 'blip')[0];
  if (clonedBlip) {
    clonedBlip.setAttributeNS(R_NS, 'r:embed', newRId);
  }

  const run = targetParagraph.ownerDocument.createElementNS(W_NS, 'w:r');
  run.appendChild(clonedDrawing);
  targetParagraph.appendChild(run);

  return {
    rid: newRId,
    node: clonedDrawing,
    extent: readDrawingExtent(clonedDrawing, defaultExtent),
    target: newRelTarget
  };
}

export function transferDrawingToCell(srcEngine, targetEngine, srcDrawingNodes, targetCell, overrideImageBytes = null, overrideExt = null, options = {}) {
  if (!srcDrawingNodes || !targetCell?.node) return false;
  const nodes = Array.isArray(srcDrawingNodes) ? srcDrawingNodes : [srcDrawingNodes];
  if (nodes.length === 0) return false;

  const srcEng = srcEngine?.engine || srcEngine;
  const tgtEng = targetEngine?.engine || targetEngine;
  if (!srcEng || !tgtEng) return false;

  let p = targetCell.node.getElementsByTagNameNS(W_NS, 'p')[0];
  if (!p) {
    p = targetCell.node.ownerDocument.createElementNS(W_NS, 'w:p');
    targetCell.node.appendChild(p);
  }
  const existingRuns = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
  existingRuns.forEach((r) => p.removeChild(r));

  targetCell.images = [];
  targetCell.relationships = [];

  let count = 0;
  for (const srcDrawingNode of nodes) {
    const transferred = cloneDrawingIntoParagraph(srcEng, tgtEng, srcDrawingNode, p, {
      overrideImageBytes,
      overrideExt,
      mediaPrefix: options?.mediaPrefix || 'image_',
      defaultExtent: options?.defaultExtent || null,
      index: count
    });
    if (!transferred) continue;
    targetCell.images.push({
      rid: transferred.rid,
      node: transferred.node,
      extent: transferred.extent
    });
    targetCell.relationships.push({
      rid: transferred.rid,
      target: transferred.target
    });
    count++;
  }

  targetCell.text = '';
  targetCell.valueText = '';
  return count > 0;
}


export function transferDrawingNodesToParagraph(srcEngine, targetEngine, srcDrawingNodes, targetParagraph, overrideImageBytes = null, overrideExt = null, options = {}) {
  if (!srcDrawingNodes || !targetParagraph) return false;
  const nodes = Array.isArray(srcDrawingNodes) ? srcDrawingNodes : [srcDrawingNodes];
  if (nodes.length === 0) return false;

  const srcEng = srcEngine?.engine || srcEngine;
  const tgtEng = targetEngine?.engine || targetEngine;
  if (!srcEng || !tgtEng) return false;

  let count = 0;
  for (const srcDrawingNode of nodes) {
    const transferred = cloneDrawingIntoParagraph(srcEng, tgtEng, srcDrawingNode, targetParagraph, {
      overrideImageBytes,
      overrideExt,
      mediaPrefix: options?.mediaPrefix || 'image_',
      defaultExtent: options?.defaultExtent || null,
      index: count
    });
    if (transferred) count++;
  }
  return count > 0;
}




