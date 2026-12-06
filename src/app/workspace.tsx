import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiFetch } from './api';
import { useAuth } from './auth';
import type { OrgSummary } from './types';
import { DEFAULT_FEATURES, type FeatureMap } from '../../shared/admin/model';
import { messageFromError } from '../../shared/errors';

interface WorkspaceValue {
  orgs: OrgSummary[];
  org: OrgSummary | null;
  orgId: string;
  platformAdmin: boolean;
  features: FeatureMap;
  consentRequired: boolean;
  setOrgId: (id: string) => void;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceValue | null>(null);
const ORG_KEY = 'smartboard:org';
const ORGS_CACHE_KEY = 'smartboard:orgs';

function readCachedOrgs(): OrgSummary[] {
  try {
    const raw = localStorage.getItem(ORGS_CACHE_KEY);
    if (!raw) return [];
    const value = JSON.parse(raw) as unknown;
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is OrgSummary => Boolean(item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string' && typeof (item as { name?: unknown }).name === 'string'));
  } catch {
    return [];
  }
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { token, signOut } = useAuth();
  const [orgs, setOrgs] = useState<OrgSummary[]>(() => readCachedOrgs());
  const [orgId, setOrgIdState] = useState<string>(() => localStorage.getItem(ORG_KEY) ?? '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [platformAdmin, setPlatformAdmin] = useState(false);
  const [features, setFeatures] = useState<FeatureMap>({ ...DEFAULT_FEATURES });
  const [consentRequired, setConsentRequired] = useState(false);

  const refresh = useCallback(async () => {
    if (!token) {
      const cached = readCachedOrgs();
      setOrgs(cached);
      setLoading(false);
      setError(cached.length > 0 ? 'أنت في وضع بدون اتصال؛ التعديلات تُحفظ محلياً.' : null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<{ orgs: OrgSummary[]; platformAdmin?: boolean; features?: FeatureMap; consentRequired?: boolean }>('/api/me', { token });
      setOrgs(result.orgs);
      setConsentRequired(Boolean(result.consentRequired));
      setPlatformAdmin(Boolean(result.platformAdmin));
      setFeatures({ ...DEFAULT_FEATURES, ...(result.features ?? {}) });
      try { localStorage.setItem(ORGS_CACHE_KEY, JSON.stringify(result.orgs)); } catch { /* ignore */ }
      setOrgIdState((current) => {
        const valid = result.orgs.some((o) => o.id === current);
        const next = valid ? current : (result.orgs[0]?.id ?? '');
        if (next) localStorage.setItem(ORG_KEY, next);
        return next;
      });
    } catch (err) {
      const cached = readCachedOrgs();
      if (cached.length > 0 && !navigator.onLine) {
        setOrgs(cached);
        setError('أنت في وضع بدون اتصال؛ التعديلات تُحفظ محلياً.');
      } else {
        const message = messageFromError(err, 'تعذّر تحميل مساحة العمل');
        setError(message);
        if (message.includes('401') || message.includes('session')) await signOut();
      }
    } finally {
      setLoading(false);
    }
  }, [token, signOut]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial async fetch
    void refresh();
  }, [refresh]);

  const setOrgId = useCallback((id: string) => {
    localStorage.setItem(ORG_KEY, id);
    setOrgIdState(id);
  }, []);

  const value = useMemo<WorkspaceValue>(() => ({
    orgs,
    org: orgs.find((o) => o.id === orgId) ?? orgs[0] ?? null,
    orgId: orgs.find((o) => o.id === orgId)?.id ?? orgs[0]?.id ?? '',
    platformAdmin,
    features,
    consentRequired,
    setOrgId,
    loading,
    error,
    refresh,
  }), [orgs, orgId, platformAdmin, features, consentRequired, setOrgId, loading, error, refresh]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
