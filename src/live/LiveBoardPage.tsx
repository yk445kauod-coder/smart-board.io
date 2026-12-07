import { useNavigate } from 'react-router-dom';
import { BoardEditor } from '../board/BoardEditor';
import { ErrorNote, Splash } from '../app/components/Shell';
import { useLiveBoard, type LiveStatus } from './useLiveBoard';
import { LiveInteractions } from './LiveInteractions';

const STATUS_LABEL: Record<LiveStatus, string> = {
  connecting: 'جارٍ الاتصال…',
  live: 'مباشر',
  stale: 'إعادة الاتصال…',
  error: 'انقطع البث',
  closed: 'انتهى البث',
};

export function LiveBoardPage({ orgId, boardId, token, share }: { orgId: string; boardId: string; token: string | null; share: string }) {
  const navigate = useNavigate();
  const { doc, title, status, error, updatedAt } = useLiveBoard(orgId, boardId, token, share);

  if (!doc) {
    if (status === 'error') {
      return (
        <div className="mx-auto max-w-lg p-6">
          <ErrorNote>{error ?? 'تعذّر فتح العرض المباشر'}</ErrorNote>
          <button type="button" onClick={() => navigate('/app/projects')} className="mt-4 rounded-lg border border-slate-200 px-4 py-2 text-sm">
            رجوع
          </button>
        </div>
      );
    }
    return <Splash label="جارٍ الاتصال بالعرض المباشر…" />;
  }

  return (
    <div className="relative">
      <div className="absolute left-1/2 top-16 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-xs shadow-elev-2">
        <span className={`h-2 w-2 rounded-full ${status === 'live' ? 'animate-pulse bg-emerald-500' : 'bg-amber-500'}`} />
        <span className="font-semibold text-slate-800">عرض مباشر</span>
        <span className="text-slate-500">{STATUS_LABEL[status]}</span>
        {updatedAt && <span className="hidden text-[10px] text-slate-400 sm:inline">آخر تحديث {new Date(updatedAt).toLocaleTimeString('ar-EG')}</span>}
      </div>
      {error && <div className="absolute left-1/2 top-28 z-40 w-[min(32rem,calc(100%-2rem))] -translate-x-1/2"><ErrorNote>{error}</ErrorNote></div>}
      <LiveInteractions orgId={orgId} boardId={boardId} token={token} share={share} mode="student" />
      <BoardEditor
        initialDoc={doc}
        title={title}
        saveState="saved"
        readOnly
        onDocChange={() => undefined}
        onBack={() => navigate('/app/projects')}
      />
    </div>
  );
}
