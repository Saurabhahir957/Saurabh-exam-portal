import React, { useMemo, useRef, useState } from 'react';
import {
  Circle,
  Compass,
  Eraser,
  Grid,
  Minus,
  MousePointer,
  Redo2,
  RotateCcw,
  Ruler,
  Save,
  Triangle,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  PX_PER_CM,
  angleBisectorPoint,
  angleDegrees,
  createEmptyScene,
  distanceCm,
  distancePx,
  midpoint,
  nextPointLabel,
  parallelDirectionPoint,
  perpendicularDirectionPoint,
  renderSceneToSvg,
  snapPoint,
} from '@/geometry/geometryMath';
import type { ConstructionElement, ConstructionPoint, ConstructionScene } from '@/types/domain';

export type GeometryTool =
  | 'select'
  | 'point'
  | 'segment'
  | 'line'
  | 'circle'
  | 'compass'
  | 'arc'
  | 'triangle'
  | 'midpoint'
  | 'perpendicular'
  | 'perp_bisector'
  | 'parallel'
  | 'bisector'
  | 'tangent'
  | 'distance'
  | 'angle'
  | 'label'
  | 'eraser';

interface GeometryWorkspaceProps {
  initialScene?: ConstructionScene;
  initialImageData?: string | null;
  readOnly?: boolean;
  onSave?: (scene: ConstructionScene, previewSvg: string, uploadedImageData?: string) => void;
}

const TOOL_HINTS: Record<GeometryTool, string> = {
  select: 'Click a point or element to inspect, or drag to pan.',
  point: 'Click anywhere on the canvas to place a labeled point.',
  segment: 'Click 2 points (or canvas) to draw a line segment.',
  line: 'Click 2 points to draw an infinite straight line.',
  circle: 'Click centre point, then radius point to draw a circle.',
  compass: 'Digital Compass: set radius (cm) above, then click centre to draw circle/arc.',
  arc: 'Click centre point, then radius point to draw a construction arc.',
  triangle: 'Click 3 vertices to construct a triangle.',
  midpoint: 'Click 2 points to construct their exact midpoint.',
  perpendicular: 'Click 2 points defining a line, then click a 3rd point for the perpendicular.',
  perp_bisector: 'Click 2 points A and B to construct the perpendicular bisector with arcs.',
  parallel: 'Click 2 points defining a line, then click a 3rd point for the parallel line.',
  bisector: 'Click 3 points (A, vertex B, C) to construct the angle bisector of ∠ABC.',
  tangent: 'Click circle centre O, then click point T on circle to draw the tangent at T.',
  distance: 'Digital Ruler: click 2 points to measure exact distance in cm.',
  angle: 'Protractor: click 3 points (A, vertex B, C) to measure ∠ABC in degrees.',
  label: 'Click an existing point to rename its label.',
  eraser: 'Click a point or element to remove it.',
};

export const GeometryWorkspace: React.FC<GeometryWorkspaceProps> = ({
  initialScene,
  initialImageData,
  readOnly = false,
  onSave,
}) => {
  const [scene, setScene] = useState<ConstructionScene>(() => initialScene ?? createEmptyScene());
  const [history, setHistory] = useState<ConstructionScene[]>([]);
  const [future, setFuture] = useState<ConstructionScene[]>([]);
  const [tool, setTool] = useState<GeometryTool>('segment');
  const [pendingPoints, setPendingPoints] = useState<string[]>([]);
  const [compassRadiusCm, setCompassRadiusCm] = useState<number>(3.5);
  const [showRuler, setShowRuler] = useState<boolean>(true);
  const [showProtractor, setShowProtractor] = useState<boolean>(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploadedImage, setUploadedImage] = useState<string | undefined>(initialImageData ?? undefined);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const ptMap = useMemo(() => new Map(scene.points.map((p) => [p.id, p])), [scene.points]);

  const commitScene = (next: ConstructionScene) => {
    setHistory((h) => [...h.slice(-29), scene]);
    setFuture([]);
    setScene(next);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setFuture((f) => [scene, ...f]);
    setHistory((h) => h.slice(0, -1));
    setScene(prev);
    setPendingPoints([]);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setHistory((h) => [...h, scene]);
    setFuture((f) => f.slice(1));
    setScene(next);
    setPendingPoints([]);
  };

  const handleReset = () => {
    commitScene(createEmptyScene());
    setPendingPoints([]);
    setSelectedId(null);
    setStatusMessage('Workspace reset.');
  };

  const getCanvasCoords = (e: React.PointerEvent<SVGSVGElement>): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const rawX = ((e.clientX - rect.left) * (760 / rect.width) - scene.panX) / scene.zoom;
    const rawY = ((e.clientY - rect.top) * (460 / rect.height) - scene.panY) / scene.zoom;
    return snapPoint(rawX, rawY, scene.gridSize, scene.snapToGrid);
  };

  const findNearestPoint = (x: number, y: number, threshold = 16): ConstructionPoint | undefined => {
    let best: ConstructionPoint | undefined;
    let bestDist = threshold / scene.zoom;
    for (const p of scene.points) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  };

  const getOrCreatePoint = (
    draftPoints: ConstructionPoint[],
    x: number,
    y: number
  ): { point: ConstructionPoint; added: boolean } => {
    const existing = findNearestPoint(x, y);
    if (existing) return { point: existing, added: false };
    const created: ConstructionPoint = {
      id: `pt-${crypto.randomUUID().slice(0, 6)}`,
      x,
      y,
      label: nextPointLabel(draftPoints),
    };
    return { point: created, added: true };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (readOnly) return;
    if (tool === 'select' && e.button === 0) {
      const coords = getCanvasCoords(e);
      const hit = findNearestPoint(coords.x, coords.y);
      if (hit) {
        setSelectedId(hit.id);
        setStatusMessage(`Selected Point ${hit.label} (${Math.round(hit.x)}, ${Math.round(hit.y)})`);
        return;
      }
      setIsPanning(true);
      panStartRef.current = { x: e.clientX, y: e.clientY, panX: scene.panX, panY: scene.panY };
      return;
    }

    const coords = getCanvasCoords(e);

    if (tool === 'eraser') {
      const hit = findNearestPoint(coords.x, coords.y);
      if (hit) {
        const nextPoints = scene.points.filter((p) => p.id !== hit.id);
        const nextElements = scene.elements.filter((el) => !el.points.includes(hit.id));
        commitScene({ ...scene, points: nextPoints, elements: nextElements });
        setStatusMessage(`Removed point ${hit.label} and connected elements.`);
      }
      return;
    }

    if (tool === 'label') {
      const hit = findNearestPoint(coords.x, coords.y);
      if (hit) {
        const nextLabel = window.prompt(`Rename point ${hit.label}:`, hit.label);
        if (nextLabel && nextLabel.trim()) {
          commitScene({
            ...scene,
            points: scene.points.map((p) => (p.id === hit.id ? { ...p, label: nextLabel.trim().slice(0, 6) } : p)),
          });
        }
      }
      return;
    }

    if (tool === 'point') {
      const { point, added } = getOrCreatePoint(scene.points, coords.x, coords.y);
      if (added) {
        commitScene({ ...scene, points: [...scene.points, point] });
        setStatusMessage(`Placed point ${point.label}`);
      }
      return;
    }

    if (tool === 'compass') {
      const { point, added } = getOrCreatePoint(scene.points, coords.x, coords.y);
      const nextPoints = added ? [...scene.points, point] : [...scene.points];
      const radiusPx = Math.max(10, compassRadiusCm * PX_PER_CM);
      const el: ConstructionElement = {
        id: `el-${crypto.randomUUID().slice(0, 6)}`,
        type: 'circle',
        points: [point.id],
        radius: radiusPx,
        color: '#1f4f8a',
        dashed: true,
        label: `r=${compassRadiusCm} cm`,
      };
      commitScene({ ...scene, points: nextPoints, elements: [...scene.elements, el] });
      setStatusMessage(`Compass circle at ${point.label} with radius ${compassRadiusCm} cm`);
      return;
    }

    // Multi-point tools
    const { point, added } = getOrCreatePoint(scene.points, coords.x, coords.y);
    const updatedPoints = added ? [...scene.points, point] : [...scene.points];
    const nextPending = [...pendingPoints, point.id];

    const resolvePt = (id: string) => updatedPoints.find((p) => p.id === id)!;

    if ((tool === 'segment' || tool === 'line' || tool === 'circle' || tool === 'arc' || tool === 'midpoint' || tool === 'distance' || tool === 'perp_bisector' || tool === 'tangent') && nextPending.length === 2) {
      const a = resolvePt(nextPending[0]);
      const b = resolvePt(nextPending[1]);
      if (a.id === b.id) {
        setPendingPoints([point.id]);
        return;
      }

      if (tool === 'perp_bisector') {
        const mid = midpoint(a, b);
        const midPt: ConstructionPoint = {
          id: `pt-${crypto.randomUUID().slice(0, 6)}`,
          x: mid.x,
          y: mid.y,
          label: nextPointLabel(updatedPoints),
        };
        const perpTarget = perpendicularDirectionPoint(a, b, mid, 160);
        const auxPt: ConstructionPoint = {
          id: `pt-${crypto.randomUUID().slice(0, 6)}`,
          x: Math.round(perpTarget.x),
          y: Math.round(perpTarget.y),
          label: nextPointLabel([...updatedPoints, midPt]),
        };
        const r = Math.max(40, distancePx(a, b) * 0.65);
        const arcA: ConstructionElement = {
          id: `el-${crypto.randomUUID().slice(0, 6)}`,
          type: 'arc',
          points: [a.id],
          radius: r,
          color: '#2a66ad',
          dashed: true,
        };
        const arcB: ConstructionElement = {
          id: `el-${crypto.randomUUID().slice(0, 6)}`,
          type: 'arc',
          points: [b.id],
          radius: r,
          color: '#2a66ad',
          dashed: true,
        };
        const bisectorLine: ConstructionElement = {
          id: `el-${crypto.randomUUID().slice(0, 6)}`,
          type: 'line',
          points: [midPt.id, auxPt.id],
          color: '#0f294a',
          dashed: false,
        };
        commitScene({
          ...scene,
          points: [...updatedPoints, midPt, auxPt],
          elements: [...scene.elements, arcA, arcB, bisectorLine],
        });
        setPendingPoints([]);
        setStatusMessage(`Constructed perpendicular bisector of ${a.label}${b.label}.`);
        return;
      }

      if (tool === 'tangent') {
        const tanTarget = perpendicularDirectionPoint(a, b, b, 160);
        const auxPt: ConstructionPoint = {
          id: `pt-${crypto.randomUUID().slice(0, 6)}`,
          x: Math.round(tanTarget.x),
          y: Math.round(tanTarget.y),
          label: nextPointLabel(updatedPoints),
        };
        const tanLine: ConstructionElement = {
          id: `el-${crypto.randomUUID().slice(0, 6)}`,
          type: 'line',
          points: [b.id, auxPt.id],
          color: '#065f46',
        };
        commitScene({
          ...scene,
          points: [...updatedPoints, auxPt],
          elements: [...scene.elements, tanLine],
        });
        setPendingPoints([]);
        setStatusMessage(`Constructed tangent at ${b.label} perpendicular to radius ${a.label}${b.label}.`);
        return;
      }

      if (tool === 'midpoint') {
        const mid = midpoint(a, b);
        const midPt: ConstructionPoint = {
          id: `pt-${crypto.randomUUID().slice(0, 6)}`,
          x: mid.x,
          y: mid.y,
          label: nextPointLabel(updatedPoints),
        };
        commitScene({ ...scene, points: [...updatedPoints, midPt] });
        setPendingPoints([]);
        setStatusMessage(`Midpoint ${midPt.label} of ${a.label}${b.label} created.`);
        return;
      }

      if (tool === 'distance') {
        const dCm = distanceCm(a, b);
        const el: ConstructionElement = {
          id: `el-${crypto.randomUUID().slice(0, 6)}`,
          type: 'segment',
          points: [a.id, b.id],
          color: '#065f46',
          dashed: true,
          measurement: `${dCm} cm`,
        };
        commitScene({ ...scene, points: updatedPoints, elements: [...scene.elements, el] });
        setPendingPoints([]);
        setStatusMessage(`Distance ${a.label}${b.label} = ${dCm} cm`);
        return;
      }

      const elType = tool === 'circle' ? 'circle' : tool === 'arc' ? 'arc' : tool === 'line' ? 'line' : 'segment';
      const el: ConstructionElement = {
        id: `el-${crypto.randomUUID().slice(0, 6)}`,
        type: elType,
        points: [a.id, b.id],
        radius: elType === 'circle' || elType === 'arc' ? distancePx(a, b) : undefined,
        color: elType === 'arc' ? '#2a66ad' : '#0f294a',
        dashed: elType === 'arc',
        measurement: elType === 'segment' ? `${distanceCm(a, b)} cm` : undefined,
      };
      commitScene({ ...scene, points: updatedPoints, elements: [...scene.elements, el] });
      setPendingPoints([]);
      setStatusMessage(`Constructed ${elType} using ${a.label} and ${b.label}`);
      return;
    }

    if ((tool === 'triangle' || tool === 'perpendicular' || tool === 'parallel' || tool === 'bisector' || tool === 'angle') && nextPending.length === 3) {
      const a = resolvePt(nextPending[0]);
      const b = resolvePt(nextPending[1]);
      const c = resolvePt(nextPending[2]);

      if (tool === 'triangle') {
        const el: ConstructionElement = {
          id: `el-${crypto.randomUUID().slice(0, 6)}`,
          type: 'triangle',
          points: [a.id, b.id, c.id],
          color: '#0f294a',
        };
        commitScene({ ...scene, points: updatedPoints, elements: [...scene.elements, el] });
        setPendingPoints([]);
        setStatusMessage(`Constructed △${a.label}${b.label}${c.label}`);
        return;
      }

      if (tool === 'angle') {
        const deg = angleDegrees(a, b, c);
        const el: ConstructionElement = {
          id: `el-${crypto.randomUUID().slice(0, 6)}`,
          type: 'angle',
          points: [a.id, b.id, c.id],
          color: '#92400e',
          measurement: `${deg}°`,
        };
        commitScene({ ...scene, points: updatedPoints, elements: [...scene.elements, el] });
        setPendingPoints([]);
        setStatusMessage(`Measured ∠${a.label}${b.label}${c.label} = ${deg}°`);
        return;
      }

      const targetCoords =
        tool === 'perpendicular'
          ? perpendicularDirectionPoint(a, b, c)
          : tool === 'parallel'
            ? parallelDirectionPoint(a, b, c)
            : angleBisectorPoint(a, b, c);

      const auxPt: ConstructionPoint = {
        id: `pt-${crypto.randomUUID().slice(0, 6)}`,
        x: Math.round(targetCoords.x),
        y: Math.round(targetCoords.y),
        label: nextPointLabel(updatedPoints),
      };
      const startPt = tool === 'bisector' ? b : c;
      const el: ConstructionElement = {
        id: `el-${crypto.randomUUID().slice(0, 6)}`,
        type: 'line',
        points: [startPt.id, auxPt.id],
        color: '#1f4f8a',
        dashed: true,
      };
      commitScene({
        ...scene,
        points: [...updatedPoints, auxPt],
        elements: [...scene.elements, el],
      });
      setPendingPoints([]);
      setStatusMessage(`Constructed ${tool} line.`);
      return;
    }

    if (added) {
      setScene({ ...scene, points: updatedPoints });
    }
    setPendingPoints(nextPending);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isPanning || !panStartRef.current) return;
    const dx = e.clientX - panStartRef.current.x;
    const dy = e.clientY - panStartRef.current.y;
    setScene((s) => ({
      ...s,
      panX: panStartRef.current!.panX + dx,
      panY: panStartRef.current!.panY + dy,
    }));
  };

  const handlePointerUp = () => {
    setIsPanning(false);
    panStartRef.current = null;
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setStatusMessage('Image must be smaller than 3 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedImage(reader.result);
        setStatusMessage(`Attached handwritten construction image: ${file.name}`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    if (!onSave) return;
    const svg = renderSceneToSvg(scene);
    onSave(scene, svg, uploadedImage);
    setStatusMessage('Geometry construction saved.');
  };

  const toolButtons: Array<{ id: GeometryTool; label: string; icon: React.ReactNode }> = [
    { id: 'select', label: 'Select / Pan', icon: <MousePointer size={14} /> },
    { id: 'point', label: 'Point', icon: <span style={{ fontWeight: 700 }}>•</span> },
    { id: 'segment', label: 'Segment', icon: <Minus size={14} /> },
    { id: 'line', label: 'Line', icon: <span>↔</span> },
    { id: 'circle', label: 'Circle', icon: <Circle size={14} /> },
    { id: 'compass', label: 'Compass', icon: <Compass size={14} /> },
    { id: 'arc', label: 'Arc', icon: <span>◠</span> },
    { id: 'triangle', label: 'Triangle', icon: <Triangle size={14} /> },
    { id: 'midpoint', label: 'Midpoint', icon: <span>M</span> },
    { id: 'perpendicular', label: 'Perpendicular', icon: <span>⊥</span> },
    { id: 'perp_bisector', label: 'Perp. Bisector', icon: <span>⊥/2</span> },
    { id: 'parallel', label: 'Parallel', icon: <span>∥</span> },
    { id: 'bisector', label: 'Angle Bisector', icon: <span>∠/2</span> },
    { id: 'tangent', label: 'Tangent', icon: <span>⊤</span> },
    { id: 'distance', label: 'Ruler Dist.', icon: <Ruler size={14} /> },
    { id: 'angle', label: 'Angle Meas.', icon: <span>∠°</span> },
    { id: 'label', label: 'Label', icon: <span>A</span> },
    { id: 'eraser', label: 'Eraser', icon: <Eraser size={14} /> },
  ];

  return (
    <div className="card" style={{ padding: '1rem' }}>
      {!readOnly && (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.65rem' }}>
            {toolButtons.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`btn btn-sm ${tool === b.id ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  setTool(b.id);
                  setPendingPoints([]);
                }}
              >
                {b.icon} {b.label}
              </button>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '0.6rem',
              alignItems: 'center',
              padding: '0.5rem 0.65rem',
              background: 'var(--bg-muted)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-color)',
              marginBottom: '0.65rem',
              fontSize: '0.84rem',
            }}
          >
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              Compass (cm):
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="15"
                value={compassRadiusCm}
                onChange={(e) => setCompassRadiusCm(Number(e.target.value) || 1)}
                style={{ width: 64, padding: '0.2rem 0.35rem', border: '1px solid var(--border-strong)', borderRadius: 4 }}
              />
            </label>

            <button
              type="button"
              className={`btn btn-sm ${scene.snapToGrid ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setScene((s) => ({ ...s, snapToGrid: !s.snapToGrid }))}
            >
              <Grid size={13} /> Snap: {scene.snapToGrid ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              className={`btn btn-sm ${showRuler ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setShowRuler((r) => !r)}
            >
              <Ruler size={13} /> Ruler
            </button>

            <button
              type="button"
              className={`btn btn-sm ${showProtractor ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setShowProtractor((p) => !p)}
            >
              Protractor
            </button>

            <button type="button" className="btn btn-sm btn-secondary" onClick={handleUndo} disabled={history.length === 0}>
              <Undo2 size={13} /> Undo
            </button>
            <button type="button" className="btn btn-sm btn-secondary" onClick={handleRedo} disabled={future.length === 0}>
              <Redo2 size={13} /> Redo
            </button>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              aria-label="Zoom In"
              onClick={() => setScene((s) => ({ ...s, zoom: Math.min(2, Number((s.zoom + 0.15).toFixed(2))) }))}
            >
              <ZoomIn size={13} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              aria-label="Zoom Out"
              onClick={() => setScene((s) => ({ ...s, zoom: Math.max(0.6, Number((s.zoom - 0.15).toFixed(2))) }))}
            >
              <ZoomOut size={13} />
            </button>
            <button type="button" className="btn btn-sm btn-secondary" onClick={handleReset}>
              <RotateCcw size={13} /> Reset
            </button>
            {onSave && (
              <button type="button" className="btn btn-sm btn-primary" onClick={handleSave}>
                <Save size={13} /> Save Construction
              </button>
            )}
          </div>

          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
            <strong>Tool Guide:</strong> {TOOL_HINTS[tool]}{' '}
            {statusMessage && <span style={{ color: 'var(--navy-700)', marginLeft: '0.5rem' }}>• {statusMessage}</span>}
          </div>
        </>
      )}

      <div
        style={{
          border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-md)',
          background: '#ffffff',
          overflow: 'hidden',
          touchAction: 'none',
        }}
      >
        <svg
          ref={svgRef}
          viewBox="0 0 760 460"
          style={{ width: '100%', height: 'auto', display: 'block', cursor: readOnly ? 'default' : 'crosshair' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          aria-label="Interactive Geometry Construction Canvas"
        >
          <defs>
            <pattern id="geom-grid" width={scene.gridSize} height={scene.gridSize} patternUnits="userSpaceOnUse">
              <path d={`M ${scene.gridSize} 0 L 0 0 0 ${scene.gridSize}`} fill="none" stroke="#e2e8f0" strokeWidth="0.7" />
            </pattern>
          </defs>
          <rect width="760" height="460" fill="url(#geom-grid)" />

          {/* Digital Ruler Overlay (cm scale: 40px = 1 cm) */}
          {showRuler && (
            <g transform="translate(20, 424)" opacity="0.85">
              <rect x="0" y="0" width="400" height="24" rx="2" fill="#f8fafc" stroke="#94a3b8" />
              {Array.from({ length: 11 }).map((_, cm) => (
                <g key={cm} transform={`translate(${cm * PX_PER_CM}, 0)`}>
                  <line x1="0" y1="0" x2="0" y2="12" stroke="#0f294a" strokeWidth="1.2" />
                  <text x="3" y="20" fontSize="9" fill="#0f294a">{cm}cm</text>
                </g>
              ))}
            </g>
          )}

          {/* Digital Protractor Overlay */}
          {showProtractor && (
            <g transform="translate(380, 260)" opacity="0.55" pointerEvents="none">
              <path d="M -120 0 A 120 120 0 0 1 120 0 Z" fill="#eff6ff" stroke="#1f4f8a" strokeWidth="1.5" />
              {[0, 30, 45, 60, 90, 120, 135, 150, 180].map((deg) => {
                const rad = (deg * Math.PI) / 180;
                const x1 = -Math.cos(rad) * 105;
                const y1 = -Math.sin(rad) * 105;
                const x2 = -Math.cos(rad) * 120;
                const y2 = -Math.sin(rad) * 120;
                return (
                  <g key={deg}>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#0f294a" strokeWidth="1" />
                    <text x={-Math.cos(rad) * 92} y={-Math.sin(rad) * 92} fontSize="8" textAnchor="middle" fill="#0f294a">
                      {deg}°
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          <g transform={`translate(${scene.panX}, ${scene.panY}) scale(${scene.zoom})`}>
            {scene.elements.map((el) => {
              if (el.type === 'segment' && el.points.length >= 2) {
                const a = ptMap.get(el.points[0]);
                const b = ptMap.get(el.points[1]);
                if (!a || !b) return null;
                return (
                  <g key={el.id}>
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={el.color}
                      strokeWidth="2.2"
                      strokeDasharray={el.dashed ? '5,4' : undefined}
                    />
                    {el.measurement && (
                      <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 7} fontSize="11" fill="#0f294a" textAnchor="middle">
                        {el.measurement}
                      </text>
                    )}
                  </g>
                );
              }
              if (el.type === 'line' && el.points.length >= 2) {
                const a = ptMap.get(el.points[0]);
                const b = ptMap.get(el.points[1]);
                if (!a || !b) return null;
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const mag = Math.hypot(dx, dy) || 1;
                return (
                  <line
                    key={el.id}
                    x1={a.x - (dx / mag) * 1200}
                    y1={a.y - (dy / mag) * 1200}
                    x2={a.x + (dx / mag) * 1200}
                    y2={a.y + (dy / mag) * 1200}
                    stroke={el.color}
                    strokeWidth="1.8"
                    strokeDasharray={el.dashed ? '5,4' : undefined}
                  />
                );
              }
              if (el.type === 'circle' && el.points.length >= 1) {
                const c = ptMap.get(el.points[0]);
                if (!c) return null;
                const r = el.radius ?? (el.points[1] && ptMap.get(el.points[1]) ? distancePx(c, ptMap.get(el.points[1])!) : 60);
                return (
                  <circle
                    key={el.id}
                    cx={c.x}
                    cy={c.y}
                    r={r}
                    fill="none"
                    stroke={el.color}
                    strokeWidth="1.8"
                    strokeDasharray={el.dashed ? '5,4' : undefined}
                  />
                );
              }
              if (el.type === 'arc' && el.points.length >= 1) {
                const c = ptMap.get(el.points[0]);
                if (!c) return null;
                const r = el.radius ?? 80;
                const x1 = c.x + r * Math.cos((-45 * Math.PI) / 180);
                const y1 = c.y + r * Math.sin((-45 * Math.PI) / 180);
                const x2 = c.x + r * Math.cos((45 * Math.PI) / 180);
                const y2 = c.y + r * Math.sin((45 * Math.PI) / 180);
                return (
                  <path
                    key={el.id}
                    d={`M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`}
                    fill="none"
                    stroke={el.color}
                    strokeWidth="1.8"
                    strokeDasharray="4,3"
                  />
                );
              }
              if (el.type === 'triangle' && el.points.length >= 3) {
                const a = ptMap.get(el.points[0]);
                const b = ptMap.get(el.points[1]);
                const c = ptMap.get(el.points[2]);
                if (!a || !b || !c) return null;
                return (
                  <polygon
                    key={el.id}
                    points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y}`}
                    fill="rgba(15,41,74,0.06)"
                    stroke={el.color}
                    strokeWidth="2"
                  />
                );
              }
              if (el.type === 'angle' && el.points.length >= 3) {
                const b = ptMap.get(el.points[1]);
                if (!b) return null;
                return (
                  <text key={el.id} x={b.x + 12} y={b.y - 12} fontSize="11" fontWeight="bold" fill="#92400e">
                    {el.measurement}
                  </text>
                );
              }
              return null;
            })}

            {scene.points.map((p) => {
              const isSelected = selectedId === p.id || pendingPoints.includes(p.id);
              return (
                <g key={p.id}>
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isSelected ? 6 : 4.5}
                    fill={isSelected ? '#b91c1c' : '#0f294a'}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                  <text x={p.x + 7} y={p.y - 7} fontSize="12" fontWeight="bold" fill="#0f294a">
                    {p.label}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {!readOnly && (
        <div style={{ marginTop: '0.75rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
          <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
            <Upload size={14} /> Upload Handwritten Construction (Alternative)
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleImageUpload} style={{ display: 'none' }} />
          </label>
          {uploadedImage && (
            <span className="badge badge-success">Handwritten construction image attached</span>
          )}
        </div>
      )}

      {uploadedImage && (
        <div style={{ marginTop: '0.75rem' }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem' }}>Attached Handwritten Construction:</div>
          <img
            src={uploadedImage}
            alt="Handwritten geometric construction"
            style={{ maxWidth: '100%', maxHeight: 240, border: '1px solid var(--border-color)', borderRadius: 6 }}
          />
        </div>
      )}
    </div>
  );
};
