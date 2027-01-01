import React, { useState } from 'react';
import { GeometryWorkspace } from '@/components/GeometryWorkspace';
import type { ConstructionScene } from '@/types/domain';

export const StudentGeometryPage: React.FC = () => {
  const [savedSvg, setSavedSvg] = useState<string | null>(null);

  const handleSave = (_scene: ConstructionScene, svg: string) => {
    setSavedSvg(svg);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Geometry Construction Workspace</h1>
          <p className="page-subtitle">
            Practice compass, straightedge, perpendicular bisector, parallel line, and triangle constructions.
          </p>
        </div>
      </div>

      <GeometryWorkspace onSave={handleSave} />

      {savedSvg && (
        <div className="card" style={{ marginTop: '1rem' }}>
          <h3>Saved Construction Snapshot</h3>
          <img alt="Saved construction" style={{ border: '1px solid var(--border-color)', borderRadius: 6, padding: '0.5rem', maxWidth: '100%' }}
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(savedSvg)}`}
          />
        </div>
      )}
    </div>
  );
};
