import type { KatexLike } from './math';

let loading: Promise<KatexLike> | null = null;

/**
 * KaTeX, its mhchem chemistry extension and its stylesheet (fonts included, bundled by the build).
 * Loaded on first use so the main bundle does not carry them.
 */
export function loadKatex(): Promise<KatexLike> {
  if (!loading) {
    loading = Promise.all([
      import('katex'),
      import('katex/contrib/mhchem'),
      import('katex/dist/katex.min.css'),
    ])
      .then(([katexModule]) => (katexModule.default ?? katexModule) as unknown as KatexLike)
      .catch((error: unknown) => {
        loading = null;
        throw error;
      });
  }
  return loading;
}
