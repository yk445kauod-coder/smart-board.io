import { memo, useMemo } from 'react';
import { Handle, Position, type NodeProps } from 'reactflow';
import { renderScene, type SceneParams } from './registry';

/** Board data for a scene: a library scene (id and params) or a checked, drawn figure (markup). */
export interface SceneNodeData {
  id?: string;
  uid?: string;
  sceneId?: string;
  params?: SceneParams;
  svg?: string;
  caption?: string;
  width?: number;
  height?: number;
}

/**
 * An illustrated scene on the board. Library scenes are drawn from their own builder, and drawn
 * figures were already rebuilt from the allow-list by the sanitizer, so the markup is safe to show.
 */
export const SceneNode = memo(({ data, selected }: NodeProps<SceneNodeData>) => {
  const width = data.width || 480;
  const height = data.height || 300;
  const captionH = data.caption ? 48 : 0;
  const markup = useMemo(() => {
    if (data.svg) return data.svg;
    if (!data.sceneId) return '';
    return renderScene(data.sceneId, data.params ?? {}, data.uid ?? data.id ?? 'scene')?.markup ?? '';
  }, [data.svg, data.sceneId, data.params, data.uid, data.id]);

  return (
    <div className="relative group" style={{ width }}>
      <Handle type="target" position={Position.Top} className="opacity-0" />
      <button
        type="button"
        className="nodrag absolute -right-3 -top-3 z-20 hidden h-7 w-7 items-center justify-center rounded-full bg-white text-slate-600 shadow group-hover:flex"
        aria-label="Delete"
        onClick={() => (window as any).deleteNode?.(data.id)}
      >
        ×
      </button>
      <div className={`overflow-hidden rounded-2xl bg-white shadow-xl ${selected ? 'ring-4 ring-indigo-300' : ''}`}>
        <div style={{ height: height - captionH }} dangerouslySetInnerHTML={{ __html: markup }} />
        {data.caption ? (
          <div dir="auto" className="flex items-center justify-center px-4 text-center text-lg font-bold text-slate-800" style={{ height: captionH }}>
            {data.caption}
          </div>
        ) : null}
      </div>
      <Handle type="source" position={Position.Bottom} className="opacity-0" />
    </div>
  );
});
SceneNode.displayName = 'SceneNode';
