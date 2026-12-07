import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { applyCommand } from '../../../shared/board/reducer';
import { emptyDoc, type BoardCommand, type BoardDoc, type BoardElement } from '../../../shared/board/model';
import { findFreeSpot } from '../../../shared/board/geometry';
import { BoardEditor, type AgentBatch } from '../../board/BoardEditor';
import { AgentPanel } from '../../ai/AgentPanel';
import { useAuth } from '../auth';
import { useWorkspace } from '../workspace';
import type { PdfSelection } from '../../pdf/PdfLab';

const PdfLab = lazy(() => import('../../pdf/PdfLab').then((module) => ({ default: module.PdfLab })));

function key(orgId: string) {
  return `smartboard:student-study:${orgId}`;
}

function load(orgId: string): BoardDoc {
  try {
    const raw = localStorage.getItem(key(orgId));
    if (!raw) return emptyDoc('سبورتي');
    const parsed = JSON.parse(raw) as BoardDoc;
    return parsed?.version === 1 ? parsed : emptyDoc('سبورتي');
  } catch {
    return emptyDoc('سبورتي');
  }
}

export function StudyPage() {
  const { token } = useAuth();
  const { orgId, org } = useWorkspace();
  const navigate = useNavigate();
  const [doc, setDoc] = useState<BoardDoc>(() => load(orgId));
  const [title, setTitle] = useState(() => load(orgId).title || 'سبورتي');
  const [agentOpen, setAgentOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfContext, setPdfContext] = useState<PdfSelection | null>(null);
  const [selection, setSelection] = useState<BoardElement | null>(null);
  const [batches, setBatches] = useState<AgentBatch[]>([]);
  const docRef = useRef(doc);
  useEffect(() => { docRef.current = doc; }, [doc]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- switching orgs reloads the local study board
    setDoc(load(orgId));
    setTitle(load(orgId).title || 'سبورتي');
  }, [orgId]);

  const persist = useCallback((next: BoardDoc, nextTitle: string) => {
    setDoc(next);
    docRef.current = next;
    try {
      localStorage.setItem(key(orgId), JSON.stringify({ ...next, title: nextTitle }));
      localStorage.setItem(`${key(orgId)}:title`, nextTitle);
    } catch {
      // The board remains usable in memory if storage is full.
    }
  }, [orgId]);

  const onApply = useCallback((commands: BoardCommand[]) => {
    setBatches((previous) => [...previous, { seq: (previous.at(-1)?.seq ?? 0) + 1, commands }]);
  }, []);

  const addPage = (page: { src: string; title: string }) => {
    const spot = findFreeSpot(docRef.current, 760, 520, { x: 70, y: 120 });
    persist(applyCommand(docRef.current, {
      type: 'element.add',
      element: { id: `pdf-${Date.now()}`, kind: 'image', ...spot, w: 760, h: 520, src: page.src, alt: page.title },
    }), title);
  };

  return (
    <div className="h-[calc(100dvh-4rem)] min-h-0">
      <BoardEditor
        initialDoc={doc}
        title={title}
        saveState="saved"
        onTitleChange={(next) => { setTitle(next); persist(docRef.current, next); }}
        onDocChange={(next) => persist(next, title)}
        onSelectionChange={setSelection}
        onBack={() => navigate('/app/projects')}
        onAgentOpen={() => setAgentOpen(true)}
        onPdfOpen={() => setPdfOpen(true)}
        agentBatches={batches}
        agentOpen={agentOpen}
      />
      {agentOpen && (
        <AgentPanel
          orgId={orgId}
          token={token}
          getDoc={() => docRef.current}
          selection={selection}
          pdfContext={pdfContext}
          onClearPdf={() => setPdfContext(null)}
          onPdfRequest={() => setPdfOpen(true)}
          onApply={onApply}
          onFocusStep={() => undefined}
          onUndoAgent={() => setBatches([])}
          onClose={() => setAgentOpen(false)}
        />
      )}
      {pdfOpen && (
        <Suspense fallback={<div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 text-sm text-white">جارٍ تحميل PDF Lab…</div>}>
          <PdfLab
            onClose={() => setPdfOpen(false)}
            onAddPage={addPage}
            onSend={(next) => { setPdfContext(next); setPdfOpen(false); setAgentOpen(true); }}
          />
        </Suspense>
      )}
      {!agentOpen && <p className="sr-only">مساحة دراسة خاصة بك داخل {org?.name ?? 'مساحتك'}.</p>}
    </div>
  );
}
