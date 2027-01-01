import { describe, expect, it } from 'vitest';
import {
  PX_PER_CM,
  angleBisectorPoint,
  angleDegrees,
  createEmptyScene,
  distanceCm,
  midpoint,
  parallelDirectionPoint,
  perpendicularDirectionPoint,
  renderSceneToSvg,
  snapPoint,
} from '@/geometry/geometryMath';

describe('geometryMath', () => {
  it('computes distance in cm using PX_PER_CM calibration', () => {
    expect(distanceCm({ x: 0, y: 0 }, { x: 3 * PX_PER_CM, y: 4 * PX_PER_CM })).toBe(5);
  });

  it('computes exact midpoint', () => {
    expect(midpoint({ x: 10, y: 20 }, { x: 30, y: 60 })).toEqual({ x: 20, y: 40 });
  });

  it('computes right angle and 60-degree angle accurately', () => {
    expect(angleDegrees({ x: 0, y: 100 }, { x: 0, y: 0 }, { x: 100, y: 0 })).toBe(90);
    expect(angleDegrees({ x: 100, y: 0 }, { x: 0, y: 0 }, { x: 50, y: 86.60254 })).toBeCloseTo(60, 0);
  });

  it('constructs perpendicular and parallel direction points', () => {
    const p1 = { x: 0, y: 0 };
    const p2 = { x: 100, y: 0 };
    const perp = perpendicularDirectionPoint(p1, p2, { x: 50, y: 0 }, 100);
    expect(perp.x).toBeCloseTo(50);
    expect(perp.y).toBeCloseTo(100);

    const par = parallelDirectionPoint(p1, p2, { x: 0, y: 40 }, 100);
    expect(par.x).toBeCloseTo(100);
    expect(par.y).toBeCloseTo(40);
  });

  it('computes angle bisector direction and grid snapping', () => {
    const bis = angleBisectorPoint({ x: 100, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 100 }, 100);
    expect(bis.x).toBeCloseTo(bis.y, 3);
    expect(snapPoint(23, 38, 20, true)).toEqual({ x: 20, y: 40 });
  });

  it('renders a scene to valid SVG markup', () => {
    const scene = createEmptyScene();
    scene.points.push({ id: 'p1', x: 40, y: 40, label: 'A' }, { id: 'p2', x: 160, y: 40, label: 'B' });
    scene.elements.push({ id: 'e1', type: 'segment', points: ['p1', 'p2'], color: '#0f294a', measurement: '3 cm' });
    const svg = renderSceneToSvg(scene);
    expect(svg).toContain('<svg');
    expect(svg).toContain('<line');
    expect(svg).toContain('3 cm');
  });
});
