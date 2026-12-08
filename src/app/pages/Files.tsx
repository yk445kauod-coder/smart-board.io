import { useCallback, useEffect, useRef, useState } from 'react';
import { Files, Upload } from 'lucide-react';
import { apiFetch, downloadFile, uploadFile } from '../api';
import { useAuth } from '../auth';
import { useWorkspace } from '../workspace';
import { can } from '../../../shared/auth/roles';
import type { StoredFile, StorageUsage } from '../types';
import { ErrorNote, Splash } from '../components/Shell';
import { messageFromError } from '../../../shared/errors';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ACCEPT = 'image/png,image/jpeg,image/webp,application/pdf';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileName(key: string): string {
  return key.split('/').pop() ?? key;
}

export function FilesPage() {
  const { token } = useAuth();
  const { orgId, org } = useWorkspace();
  const canWrite = org ? can(org.role, 'storage.write') : false;
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [usage, setUsage] = useState<StorageUsage | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError(null);
    try {
      const [result, usageResult] = await Promise.all([
        apiFetch<{ files: StoredFile[] }>(`/api/orgs/${orgId}/files`, { token }),
        apiFetch<StorageUsage>(`/api/orgs/${orgId}/storage`, { token }),
      ]);
      setFiles(result.files);
      setUsage(usageResult);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تحميل الملفات'));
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
    setTimeout(() => setNotice(null), 3000);
  };

  const upload = async (file: File | undefined) => {
    if (!file || !orgId) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('الحد الأقصى للملف 10 MB');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      await uploadFile(token ?? '', orgId, file);
      await load();
      flash('تم رفع الملف');
    } catch (err) {
      setError(messageFromError(err, 'تعذّر رفع الملف'));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const download = async (file: StoredFile) => {
    setBusyKey(file.key);
    setError(null);
    try {
      const result = await downloadFile(token ?? '', orgId ?? '', file.key);
      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = result.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      setError(messageFromError(err, 'تعذّر تنزيل الملف'));
    } finally {
      setBusyKey(null);
    }
  };

  const remove = async (file: StoredFile) => {
    if (!window.confirm(`حذف ${fileName(file.key)}؟`)) return;
    setBusyKey(file.key);
    setError(null);
    try {
      await apiFetch(`/api/orgs/${orgId}/files?key=${encodeURIComponent(file.key)}`, { method: 'DELETE', token });
      setFiles((current) => current.filter((item) => item.key !== file.key));
      flash('تم حذف الملف');
    } catch (err) {
      setError(messageFromError(err, 'تعذّر حذف الملف'));
    } finally {
      setBusyKey(null);
    }
  };

  if (loading && files.length === 0) return <Splash label="جارٍ تحميل الملفات…" />;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><Files className="h-6 w-6 text-emerald-700" aria-hidden="true" />الملفات</h1>
          <p className="text-sm text-slate-500">صور وPDFs خاصة بمؤسستك، محفوظة في Neon Object Storage.</p>
        </div>
        {canWrite && (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"><Upload className="h-4 w-4" aria-hidden="true" />
            {uploading ? 'جارٍ الرفع…' : 'رفع ملف'}
            <input
              ref={inputRef}
              type="file"
              className="sr-only"
              accept={ACCEPT}
              disabled={uploading}
              data-testid="file-input"
              onChange={(event) => void upload(event.target.files?.[0])}
            />
          </label>
        )}
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      {notice && <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</div>}

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-slate-900">ملفات المؤسسة</h2>
            <p className="mt-1 text-xs text-slate-500">
              PNG أو JPG أو WebP أو PDF · بحد أقصى 10 MB · تُخزَّن بمفاتيح عشوائية داخل مساحة المؤسسة.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500">{files.length} ملف</span>
        </div>
        {usage && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{formatBytes(usage.usedBytes)} مستخدم من {formatBytes(usage.orgLimitBytes)}</span>
              <span>{Math.min(100, Math.round((usage.usedBytes / usage.orgLimitBytes) * 100))}%</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-500"
                style={{ width: `${Math.min(100, (usage.usedBytes / usage.orgLimitBytes) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {files.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            <span className="inline-flex items-center gap-2"><Files className="h-5 w-5 text-emerald-700" aria-hidden="true" />لا توجد ملفات بعد. ارفع صورة أو PDF لتظهر هنا.</span>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-right text-xs text-slate-500">
                  <th className="px-2 py-2 font-medium">الملف</th>
                  <th className="px-2 py-2 font-medium">الحجم</th>
                  <th className="px-2 py-2 font-medium">آخر تعديل</th>
                  <th className="px-2 py-2" />
                </tr>
              </thead>
              <tbody>
                {files.map((file) => (
                  <tr key={file.key} data-testid="file-row" data-key={file.key} className="border-b border-slate-100 last:border-0">
                    <td className="max-w-[18rem] truncate px-2 py-3 font-mono text-xs text-slate-700" title={file.key}>
                      {fileName(file.key)}
                    </td>
                    <td className="px-2 py-3 text-xs text-slate-500">{formatBytes(file.size)}</td>
                    <td className="px-2 py-3 text-xs text-slate-500">
                      {file.lastModified ? new Date(file.lastModified).toLocaleString('ar-EG') : '—'}
                    </td>
                    <td className="px-2 py-3 text-left">
                      <div className="flex justify-end gap-3">
                        <button
                          type="button"
                          disabled={busyKey === file.key}
                          onClick={() => void download(file)}
                          className="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-50"
                        >
                          تنزيل
                        </button>
                        {canWrite && (
                          <button
                            type="button"
                            disabled={busyKey === file.key}
                            onClick={() => void remove(file)}
                            className="text-xs text-rose-500 hover:underline disabled:opacity-50"
                          >
                            حذف
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
