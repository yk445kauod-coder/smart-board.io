import React, { memo } from 'react';
import type { NodeProps } from 'reactflow';
import { ElementData } from '../types';
import { R3dfrPlayer } from '../services/ai/teacherAgent/r3dfr/R3dfrPlayer';
import type { R3dfrSpec } from '../services/ai/teacherAgent/r3dfr/frames';

/** 3D look laid over an element. "Flat" removes this overlay only; the element underneath is unchanged. */
export const R3dfrNode = memo(({ data }: NodeProps<ElementData>) => {
  const r = data.r3dfr;
  if (!r) return null;
  const spec: R3dfrSpec = { points: r.points, depth: r.depth, material: r.material as R3dfrSpec['material'], color: r.color };
  return (
    <div className="group relative overflow-hidden rounded-2xl shadow-sm" style={{ width: data.width ?? 280, height: data.height ?? 200 }}>
      <R3dfrPlayer spec={spec} spin={r.spin} title={data.title ?? 'عنصر ثلاثي الأبعاد'} onFlat={() => (window as any).deleteNode?.(data.id)} />
    </div>
  );
});
