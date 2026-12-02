import { AwsClient } from 'aws4fetch';
import { isRetryableStatus } from '../shared/errors';
import { isNetworkError, retry, TransientError } from '../shared/retry';

export const STORAGE_CACHE_CONTROL = 'private, max-age=31536000, immutable';

export interface StoredObjectInfo {
  key: string;
  size: number;
  lastModified: string;
  etag: string | null;
}

export interface StoredObject extends StoredObjectInfo {
  body: ArrayBuffer;
  contentType: string;
  cacheControl: string;
}

export interface GetResult {
  object: StoredObject | null;
  notModified: boolean;
}

/** Swappable storage boundary: Neon S3 today, IndexedDB/R2 later. */
export interface StorageProvider {
  put(key: string, body: ArrayBuffer, contentType: string): Promise<void>;
  get(key: string, ifNoneMatch?: string): Promise<GetResult>;
  head(key: string): Promise<StoredObjectInfo | null>;
  list(prefix: string): Promise<StoredObjectInfo[]>;
  delete(key: string): Promise<void>;
}

const SAFE_KEY = /^[a-zA-Z0-9][a-zA-Z0-9/_.-]{0,300}$/;

export function assertSafeKey(key: string): void {
  if (!SAFE_KEY.test(key) || key.includes('..') || key.includes('//')) {
    throw new Error('unsafe storage key');
  }
}

function xmlValue(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return match?.[1]?.trim() ?? '';
}

function decodeXml(value: string): string {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#34;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&apos;', "'");
}

function parseList(xml: string): StoredObjectInfo[] {
  return [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)]
    .map((match) => {
      const block = match[1] ?? '';
      const key = decodeXml(xmlValue(block, 'Key'));
      if (!key) return null;
      return {
        key,
        size: Number(xmlValue(block, 'Size')) || 0,
        lastModified: xmlValue(block, 'LastModified'),
        etag: decodeXml(xmlValue(block, 'ETag')) || null,
      };
    })
    .filter((item): item is StoredObjectInfo => item !== null);
}

export class S3Storage implements StorageProvider {
  private readonly client: AwsClient;
  private readonly base: string;

  constructor(
    config: { accessKeyId: string; secretAccessKey: string; endpoint: string; region: string },
    private readonly bucket = 'uploads',
  ) {
    this.client = new AwsClient({
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      service: 's3',
      region: config.region,
    });
    this.base = config.endpoint.replace(/\/+$/, '');
  }

  private url(key: string): string {
    assertSafeKey(key);
    return `${this.base}/${this.bucket}/${key.split('/').map(encodeURIComponent).join('/')}`;
  }

  private bucketUrl(): string {
    return `${this.base}/${this.bucket}`;
  }

  private request(url: string, init: RequestInit): Promise<Response> {
    return retry(async () => {
      const response = await this.client.fetch(url, init);
      if (isRetryableStatus(response.status)) {
        throw new TransientError(`storage HTTP ${response.status}`, response.status);
      }
      return response;
    }, {
      attempts: 3,
      baseDelayMs: 120,
      maxDelayMs: 600,
      shouldRetry: (error) => error instanceof TransientError || isNetworkError(error),
    });
  }

  async put(key: string, body: ArrayBuffer, contentType: string): Promise<void> {
    const res = await this.request(this.url(key), {
      method: 'PUT',
      body,
      headers: { 'content-type': contentType, 'cache-control': STORAGE_CACHE_CONTROL },
    });
    if (!res.ok) throw new Error(`storage put failed: ${res.status}`);
  }

  async get(key: string, ifNoneMatch?: string): Promise<GetResult> {
    const headers: Record<string, string> = {};
    if (ifNoneMatch) headers['if-none-match'] = ifNoneMatch;
    const res = await this.request(this.url(key), { method: 'GET', headers });
    if (res.status === 304) return { object: null, notModified: true };
    if (res.status === 404) return { object: null, notModified: false };
    if (!res.ok) throw new Error(`storage get failed: ${res.status}`);
    const body = await res.arrayBuffer();
    return {
      object: {
        key,
        size: body.byteLength,
        body,
        contentType: res.headers.get('content-type') ?? 'application/octet-stream',
        cacheControl: res.headers.get('cache-control') ?? STORAGE_CACHE_CONTROL,
        etag: res.headers.get('etag'),
        lastModified: res.headers.get('last-modified') ?? '',
      },
      notModified: false,
    };
  }

  async head(key: string): Promise<StoredObjectInfo | null> {
    const res = await this.request(this.url(key), { method: 'HEAD' });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`storage head failed: ${res.status}`);
    return {
      key,
      size: Number(res.headers.get('content-length') ?? 0),
      lastModified: res.headers.get('last-modified') ?? '',
      etag: res.headers.get('etag'),
    };
  }

  async list(prefix: string): Promise<StoredObjectInfo[]> {
    if (prefix) assertSafeKey(prefix);
    const all: StoredObjectInfo[] = [];
    let token = '';
    do {
      const params = new URLSearchParams({ 'list-type': '2', prefix, 'max-keys': '1000' });
      if (token) params.set('continuation-token', token);
      const res = await this.request(`${this.bucketUrl()}?${params.toString()}`, { method: 'GET' });
      if (!res.ok) throw new Error(`storage list failed: ${res.status}`);
      const xml = await res.text();
      all.push(...parseList(xml));
      token = xmlValue(xml, 'IsTruncated') === 'true' ? decodeXml(xmlValue(xml, 'NextContinuationToken')) : '';
    } while (token);
    return all;
  }

  async delete(key: string): Promise<void> {
    const res = await this.request(this.url(key), { method: 'DELETE' });
    if (!res.ok && res.status !== 404) throw new Error(`storage delete failed: ${res.status}`);
  }
}

export class MemoryStorage implements StorageProvider {
  private readonly objects = new Map<string, StoredObject>();
  private sequence = 0;

  async put(key: string, body: ArrayBuffer, contentType: string): Promise<void> {
    assertSafeKey(key);
    const etag = `"memory-${++this.sequence}"`;
    this.objects.set(key, {
      key,
      body,
      contentType,
      cacheControl: STORAGE_CACHE_CONTROL,
      size: body.byteLength,
      etag,
      lastModified: new Date().toISOString(),
    });
  }

  async get(key: string, ifNoneMatch?: string): Promise<GetResult> {
    assertSafeKey(key);
    const object = this.objects.get(key);
    if (!object) return { object: null, notModified: false };
    if (ifNoneMatch && object.etag === ifNoneMatch) return { object: null, notModified: true };
    return { object, notModified: false };
  }

  async head(key: string): Promise<StoredObjectInfo | null> {
    assertSafeKey(key);
    const object = this.objects.get(key);
    if (!object) return null;
    const { body: _body, contentType: _contentType, cacheControl: _cacheControl, ...info } = object;
    return info;
  }

  async list(prefix: string): Promise<StoredObjectInfo[]> {
    assertSafeKey(prefix);
    return [...this.objects.values()]
      .filter((object) => object.key.startsWith(prefix))
      .map(({ body: _body, contentType: _contentType, cacheControl: _cacheControl, ...info }) => info);
  }

  async delete(key: string): Promise<void> {
    this.objects.delete(key);
  }
}

export const ALLOWED_UPLOADS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
