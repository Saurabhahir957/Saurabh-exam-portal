import { PX_PER_CM, distanceCm } from '@/geometry/geometryMath';
import type { ConstructionScene } from '@/types/domain';

export interface GeometryEvalRequirement {
  minPoints?: number;
  minSegments?: number;
  minCircles?: number;
  minTriangles?: number;
  targetSegmentCm?: number;
  targetCircleRadiusCm?: number;
  toleranceCm?: number;
  requirePerpendicular?: boolean;
}

export interface GeometryEvalResult {
  awardedMarks: number;
  maxMarks: number;
  confidence: number;
  requiresManualReview: boolean;
  feedback: string;
}

/**
 * Deterministic verification of structured ConstructionScene JSON.
 * Distinguishes empty/trivial drawings from mathematically valid constructions
 * and routes ambiguous or handwritten submissions to manual review.
 */
export function evaluateGeometryScene(
  scene: ConstructionScene | undefined,
  maxMarks: number,
  req: GeometryEvalRequirement = {}
): GeometryEvalResult {
  if (!scene || scene.points.length === 0 || scene.elements.length === 0) {
    return {
      awardedMarks: 0,
      maxMarks,
      confidence: 1,
      requiresManualReview: true,
      feedback: 'No geometric construction elements were drawn.',
    };
  }

  const ptMap = new Map(scene.points.map((p) => [p.id, p]));
  const tol = req.toleranceCm ?? 0.25;
  const checks: Array<{ passed: boolean; weight: number; label: string }> = [];

  if (req.minPoints) {
    checks.push({
      passed: scene.points.length >= req.minPoints,
      weight: 0.2,
      label: `Points (${scene.points.length}/${req.minPoints})`,
    });
  }

  if (req.minSegments) checks.push({ passed: scene.elements.filter(el => el.type === 'segment').length >= req.minSegments, weight: 0.2, label: 'Minimum segments' });
  if (req.minCircles) checks.push({ passed: scene.elements.filter(el => el.type === 'circle').length >= req.minCircles, weight: 0.2, label: 'Minimum circles' });
  if (req.targetSegmentCm !== undefined) {
    const segments = scene.elements.filter((el) => el.type === 'segment' && el.points.length >= 2);
    const hasMatch = segments.some((seg) => {
      const a = ptMap.get(seg.points[0]);
      const b = ptMap.get(seg.points[1]);
      if (!a || !b) return false;
      return Math.abs(distanceCm(a, b) - req.targetSegmentCm!) <= tol;
    });
    checks.push({
      passed: hasMatch,
      weight: 0.4,
      label: `Target segment ${req.targetSegmentCm} cm (±${tol} cm)`,
    });
  }

  if (req.targetCircleRadiusCm !== undefined) {
    const circles = scene.elements.filter((el) => el.type === 'circle' || el.type === 'arc');
    const hasRadius = circles.some((c) => {
      const rPx = c.radius ?? 0;
      const rCm = rPx / PX_PER_CM;
      return Math.abs(rCm - req.targetCircleRadiusCm!) <= tol;
    });
    checks.push({
      passed: hasRadius,
      weight: 0.4,
      label: `Circle/Arc radius ${req.targetCircleRadiusCm} cm`,
    });
  }

  if (req.minTriangles) {
    const triCount = scene.elements.filter((el) => el.type === 'triangle').length;
    checks.push({
      passed: triCount >= req.minTriangles,
      weight: 0.4,
      label: `Triangle constructed (${triCount}/${req.minTriangles})`,
    });
  }

  if (req.requirePerpendicular) {
    const lines = scene.elements.filter((el) => (el.type === 'line' || el.type === 'segment') && el.points.length >= 2);
    let foundPerp = false;
    for (let i = 0; i < lines.length; i++) {
      for (let j = i + 1; j < lines.length; j++) {
        const a1 = ptMap.get(lines[i].points[0]);
        const b1 = ptMap.get(lines[i].points[1]);
        const a2 = ptMap.get(lines[j].points[0]);
        const b2 = ptMap.get(lines[j].points[1]);
        if (!a1 || !b1 || !a2 || !b2) continue;
        const dx1 = b1.x - a1.x;
        const dy1 = b1.y - a1.y;
        const dx2 = b2.x - a2.x;
        const dy2 = b2.y - a2.y;
        const mag = Math.hypot(dx1, dy1) * Math.hypot(dx2, dy2);
        if (mag > 0 && Math.abs((dx1 * dx2 + dy1 * dy2) / mag) <= 0.08) {
          foundPerp = true;
        }
      }
    }
    checks.push({
      passed: foundPerp,
      weight: 0.4,
      label: 'Perpendicular relationship',
    });
  }

  if (checks.length === 0) {
    return {
      awardedMarks: 0,
      maxMarks,
      confidence: 0.4,
      requiresManualReview: true,
      feedback: `Construction recorded (${scene.points.length} points, ${scene.elements.length} elements). Routed to faculty review.`,
    };
  }

  const totalWeight = checks.reduce((s, c) => s + c.weight, 0);
  const earnedWeight = checks.filter((c) => c.passed).reduce((s, c) => s + c.weight, 0);
  const ratio = totalWeight > 0 ? earnedWeight / totalWeight : 0;
  const awardedMarks = Number((ratio * maxMarks).toFixed(2));
  const summary = checks.map((c) => `${c.passed ? '✓' : '✗'} ${c.label}`).join('; ');

  return {
    awardedMarks,
    maxMarks,
    confidence: Math.min(0.65, ratio),
    requiresManualReview: true,
    feedback: summary,
  };
}
