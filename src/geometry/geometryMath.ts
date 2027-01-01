import type { ConstructionPoint, ConstructionScene } from '@/types/domain';

export const PX_PER_CM = 40;

export function distancePx(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function distanceCm(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Number((distancePx(a, b) / PX_PER_CM).toFixed(2));
}

export function midpoint(a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number } {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/**
 * Angle ABC in degrees (0 to 180) at vertex B.
 */
export function angleDegrees(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number }
): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const mag1 = Math.hypot(v1x, v1y);
  const mag2 = Math.hypot(v2x, v2y);
  if (mag1 === 0 || mag2 === 0) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (mag1 * mag2)));
  return Number(((Math.acos(cos) * 180) / Math.PI).toFixed(1));
}

export function snapPoint(x: number, y: number, gridSize: number, enabled: boolean): { x: number; y: number } {
  if (!enabled || gridSize <= 0) return { x: Math.round(x), y: Math.round(y) };
  return {
    x: Math.round(x / gridSize) * gridSize,
    y: Math.round(y / gridSize) * gridSize,
  };
}

/**
 * Returns a second point defining a line through `through` parallel to segment (p1, p2).
 */
export function parallelDirectionPoint(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  through: { x: number; y: number },
  length = 240
): { x: number; y: number } {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const mag = Math.hypot(dx, dy) || 1;
  return {
    x: through.x + (dx / mag) * length,
    y: through.y + (dy / mag) * length,
  };
}

/**
 * Returns a second point defining a line through `through` perpendicular to segment (p1, p2).
 */
export function perpendicularDirectionPoint(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  through: { x: number; y: number },
  length = 240
): { x: number; y: number } {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const mag = Math.hypot(dx, dy) || 1;
  return {
    x: through.x + (-dy / mag) * length,
    y: through.y + (dx / mag) * length,
  };
}

/**
 * Returns a point along the angle bisector of angle ABC (vertex B).
 */
export function angleBisectorPoint(
  a: { x: number; y: number },
  b: { x: number; y: number },
  c: { x: number; y: number },
  length = 200
): { x: number; y: number } {
  const u1x = a.x - b.x;
  const u1y = a.y - b.y;
  const m1 = Math.hypot(u1x, u1y) || 1;
  const u2x = c.x - b.x;
  const u2y = c.y - b.y;
  const m2 = Math.hypot(u2x, u2y) || 1;
  const bx = u1x / m1 + u2x / m2;
  const by = u1y / m1 + u2y / m2;
  const bm = Math.hypot(bx, by);
  if (bm < 1e-6) {
    // 180 degree straight angle -> perpendicular
    return perpendicularDirectionPoint(a, c, b, length);
  }
  return {
    x: b.x + (bx / bm) * length,
    y: b.y + (by / bm) * length,
  };
}

export function nextPointLabel(existing: ConstructionPoint[]): string {
  const used = new Set(existing.map((p) => p.label));
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let i = 0; i < alphabet.length; i++) {
    if (!used.has(alphabet[i])) return alphabet[i];
  }
  return `P${existing.length + 1}`;
}

export function createEmptyScene(): ConstructionScene {
  return {
    version: 1,
    gridSize: 20,
    snapToGrid: true,
    points: [],
    elements: [],
    zoom: 1,
    panX: 0,
    panY: 0,
  };
}

export function renderSceneToSvg(scene: ConstructionScene, width = 760, height = 460): string {
  const ptMap = new Map(scene.points.map((p) => [p.id, p]));
  const parts: string[] = [];

  for (const el of scene.elements) {
    if (el.type === 'segment' && el.points.length >= 2) {
      const a = ptMap.get(el.points[0]);
      const b = ptMap.get(el.points[1]);
      if (a && b) {
        parts.push(
          `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${el.color}" stroke-width="2" ${el.dashed ? 'stroke-dasharray="5,4"' : ''} />`
        );
        if (el.measurement) {
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2 - 6;
          parts.push(`<text x="${mx}" y="${my}" font-size="11" fill="#0f294a" text-anchor="middle">${el.measurement}</text>`);
        }
      }
    } else if (el.type === 'line' && el.points.length >= 2) {
      const a = ptMap.get(el.points[0]);
      const b = ptMap.get(el.points[1]);
      if (a && b) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const mag = Math.hypot(dx, dy) || 1;
        const x1 = a.x - (dx / mag) * 1200;
        const y1 = a.y - (dy / mag) * 1200;
        const x2 = a.x + (dx / mag) * 1200;
        const y2 = a.y + (dy / mag) * 1200;
        parts.push(
          `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${el.color}" stroke-width="1.8" ${el.dashed ? 'stroke-dasharray="5,4"' : ''} />`
        );
      }
    } else if (el.type === 'circle' && el.points.length >= 1) {
      const c = ptMap.get(el.points[0]);
      const r = el.radius ?? (el.points[1] && ptMap.get(el.points[1]) ? distancePx(c!, ptMap.get(el.points[1])!) : 60);
      if (c) {
        parts.push(
          `<circle cx="${c.x}" cy="${c.y}" r="${r}" fill="none" stroke="${el.color}" stroke-width="1.8" ${el.dashed ? 'stroke-dasharray="5,4"' : ''} />`
        );
      }
    } else if (el.type === 'arc' && el.points.length >= 1) {
      const c = ptMap.get(el.points[0]);
      const r = el.radius ?? 80;
      const sa = ((el.startAngle ?? -45) * Math.PI) / 180;
      const ea = ((el.endAngle ?? 45) * Math.PI) / 180;
      if (c) {
        const x1 = c.x + r * Math.cos(sa);
        const y1 = c.y + r * Math.sin(sa);
        const x2 = c.x + r * Math.cos(ea);
        const y2 = c.y + r * Math.sin(ea);
        parts.push(
          `<path d="M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}" fill="none" stroke="${el.color}" stroke-width="1.8" stroke-dasharray="4,3" />`
        );
      }
    } else if (el.type === 'triangle' && el.points.length >= 3) {
      const a = ptMap.get(el.points[0]);
      const b = ptMap.get(el.points[1]);
      const c = ptMap.get(el.points[2]);
      if (a && b && c) {
        parts.push(
          `<polygon points="${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y}" fill="rgba(15,41,74,0.06)" stroke="${el.color}" stroke-width="2" />`
        );
      }
    } else if (el.type === 'angle' && el.points.length >= 3) {
      const b = ptMap.get(el.points[1]);
      if (b && el.measurement) {
        parts.push(`<text x="${b.x + 12}" y="${b.y - 12}" font-size="11" fill="#92400e" font-weight="bold">${el.measurement}</text>`);
      }
    }
  }

  for (const p of scene.points) {
    parts.push(`<circle cx="${p.x}" cy="${p.y}" r="4" fill="#0f294a" stroke="#ffffff" stroke-width="1.5" />`);
    parts.push(`<text x="${p.x + 7}" y="${p.y - 7}" font-size="12" font-weight="bold" fill="#0f294a">${p.label}</text>`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" height="100%">${parts.join('')}</svg>`;
}
