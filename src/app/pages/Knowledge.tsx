import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Upload } from 'lucide-react';
import { apiFetch } from '../api';
import { useAuth } from '../auth';
import { useWorkspace } from '../workspace';
import { can } from '../../../shared/auth/roles';
import { ErrorNote, Splash } from '../components/Shell';
import { messageFromError } from '../../../shared/errors';
import type { KnowledgeDocumentSummary } from '../../../shared/knowledge/model';
import { extractKnowledgeFile } from '../../knowledge/extract';

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ACCEPT = '.pdf,.docx,.txt,.md,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const KIND_LABEL: Record<KnowledgeDocumentSummary['kind'], string> = {
  pdf: 'PDF',
  docx: 'Word',
  txt: 'نص',
  text: 'نص',
};

export function KnowledgePage() {
  const { token } = useAuth();
  const { orgId, org } = useWorkspace();
  const canWrite = org ? can(org.role, 'library.write') : false;
  const inputRef = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<KnowledgeDocumentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<{ documents: KnowledgeDocumentSummary[] }>(`/api/orgs/${orgId}/knowledge`, { token });
      setDocuments(result.documents);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تحميل قاعدة المعرفة'));
    } finally {
      setLoading(false);
    }
  }, [orgId, token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial async fetch
    void load();
  }, [load]);

  const flash = (message: string) => {
    setNotice(message);
    setTimeout(() => setNotice(null), 4000);
  };

  const upload = async (file: File | undefined) => {
    if (!file || !orgId) return;
    if (file.size > MAX_FILE_BYTES) {
      setError('الحد الأقصى للملف 25 ميجابايت.');
      return;
    }
    setUploading(true);
    setError(null);
    setProgress('جارٍ استخراج النص…');
    try {
      const extracted = await extractKnowledgeFile(file);
      if (extracted.text.trim().length < 20) throw new Error('no_extractable_text');
      setProgress('جارٍ تحويل النص إلى متجهات… قد يستغرق دقيقة.');
      const title = file.name.replace(/\.[^.]+$/, '').slice(0, 200) || 'مستند';
      await apiFetch(`/api/orgs/${orgId}/knowledge`, {
        method: 'POST',
        token,
        body: {
          title,
          kind: extracted.kind,
          sourceName: file.name.slice(0, 200),
          pages: extracted.pages,
          text: extracted.text,
        },
      });
      await load();
      flash(`أُضيف «${title}» إلى قاعدة معرفة المؤسسة.`);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر إضافة المستند. تأكد أن الملف يحتوي نصاً قابلاً للاستخراج.'));
    } finally {
      setUploading(false);
      setProgress('');
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const remove = async (document: KnowledgeDocumentSummary) => {
    if (!window.confirm(`حذف «${document.title}» من قاعدة المعرفة؟`)) return;
    setError(null);
    try {
      await apiFetch(`/api/orgs/${orgId}/knowledge/${document.id}`, { method: 'DELETE', token });
      setDocuments((current) => current.filter((item) => item.id !== document.id));
      flash('تم حذف المستند.');
    } catch (err) {
      setError(messageFromError(err, 'تعذّر حذف المستند'));
    }
  };

  if (loading && documents.length === 0) return <Splash label="جارٍ تحميل قاعدة المعرفة…" />;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><BookOpen className="h-6 w-6 text-emerald-700" aria-hidden="true" />قاعدة معرفة المؤسسة</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            ارفع كتبك وملفاتك؛ يستخرج المتصفح النص، ثم يحوّله الخادم إلى متجهات (BGE-M3) ويستخدمه الوكيل تلقائياً في دروس المؤسسة.
          </p>
        </div>
        {canWrite && (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"><Upload className="h-4 w-4" aria-hidden="true" />
            {uploading ? 'جارٍ المعالجة…' : 'إضافة مستند'}
            <input
              ref={inputRef}
              type="file"
              className="sr-only"
              accept={ACCEPT}
              disabled={uploading}
              data-testid="knowledge-input"
              onChange={(event) => void upload(event.target.files?.[0])}
            />
          </label>
        )}
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {notice && <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</div>}
      {progress && <div className="rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-800">{progress}</div>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-slate-900">مصادر الوكيل</h2>
            <p className="mt-1 text-xs text-slate-500">PDF وWord وTXT · استخراج داخل المتصفح · حد 25 MB و120 مقطعاً لكل مستند.</p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500">{documents.length} مستند</span>
        </div>

        {documents.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            <span className="inline-flex items-center gap-2"><BookOpen className="h-5 w-5 text-emerald-700" aria-hidden="true" />لا توجد مصادر بعد. أضف كتاباً أو مذكرة، ثم اطلب من المدرس الذكي درساً أو امتحاناً وسيستخدمها.</span>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-right text-xs text-slate-500">
                  <th className="py-2 font-medium">المستند</th>
                  <th className="py-2 font-medium">النوع</th>
                  <th className="py-2 font-medium">المقاطع</th>
                  <th className="py-2 font-medium">أُضيف</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {documents.map((document) => (
                  <tr key={document.id} className="border-b border-slate-100 last:border-0">
                    <td className="max-w-[24rem] py-3">
                      <p className="truncate font-medium text-slate-800">{document.title}</p>
                      <p className="truncate text-[11px] text-slate-400">{document.sourceName}</p>
                    </td>
                    <td className="py-3 text-slate-600">
                      {KIND_LABEL[document.kind]}{document.pages ? ` · ${document.pages} صفحة` : ''}
                    </td>
                    <td className="py-3 text-slate-600">{document.chunks}</td>
                    <td className="py-3 text-xs text-slate-500">{new Date(document.createdAt).toLocaleDateString('ar-EG')}</td>
                    <td className="py-3 text-left">
                      {canWrite && (
                        <button type="button" onClick={() => void remove(document)} className="rounded-lg border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50">
                          حذف
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-900">
        <strong>الحدود:</strong> 5 رفعاً في الدقيقة، 200 مستند للمؤسسة، و120 مقطعاً للمستند. التحويل يستخدم حصة Workers AI المجانية؛ عند نفادها يبقى الرفع متوقفاً مؤقتاً والسبورة تعمل.
      </section>
    </div>
  );
}
