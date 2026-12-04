import { patchSettings, readSettings } from '@/utils/storage';

export const OFFICIAL_GITHUB_URL = 'https://github.com/';

export const DEFAULT_GITHUB_PROXIES = [
  OFFICIAL_GITHUB_URL,
  'https://ghproxy.net/',
  'https://github.akams.cn/',
  'https://proxy.pipers.cn/',
  'https://gitclone.com/',
  'https://gh-proxy.com/',
];

export interface ProxyProbeResult {
  url: string;
  latency: number; // 毫秒，-1 表示超时或不可达
  ok: boolean;
}

/**
 * 规范化代理地址（补充协议与末尾斜杠）
 */
export function normalizeProxyUrl(rawUrl: string): string {
  let url = (rawUrl || '').trim();
  if (!url) return '';
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = `https://${url}`;
  }
  if (!url.endsWith('/')) {
    url = `${url}/`;
  }
  return url;
}

/**
 * 判断是否为 GitHub 官方默认地址
 */
export function isOfficialProxy(rawUrl: string): boolean {
  const clean = normalizeProxyUrl(rawUrl);
  return clean === 'https://github.com/' || clean === 'http://github.com/';
}

/**
 * 广播代理配置变更通知
 */
export function notifyProxyChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('byerun:proxy-updated'));
  }
}

/**
 * 获取代理列表（优先读取配置缓存，未配置则读取默认值）
 */
export function getProxyList(): string[] {
  try {
    const parsed = readSettings().githubProxies;
    if (Array.isArray(parsed) && parsed.length > 0) {
      const list = parsed.map(normalizeProxyUrl).filter(Boolean);
      if (!list.some(isOfficialProxy)) {
        list.unshift(OFFICIAL_GITHUB_URL);
      }
      return list;
    }
  } catch {}
  return [...DEFAULT_GITHUB_PROXIES];
}

/**
 * 保存代理列表
 */
export function saveProxyList(list: string[]): void {
  try {
    const cleaned = list.map(normalizeProxyUrl).filter(Boolean);
    const unique = Array.from(new Set(cleaned));
    patchSettings({ githubProxies: unique });
    notifyProxyChange();
  } catch {}
}

/**
 * 恢复默认代理列表
 */
export function resetProxyList(): string[] {
  const defaults = [...DEFAULT_GITHUB_PROXIES];
  saveProxyList(defaults);
  setActiveProxy(defaults[0]);
  return defaults;
}

/**
 * 获取当前选中的加速代理节点
 */
export function getActiveProxy(): string {
  try {
    const active = readSettings().githubActiveProxy;
    if (typeof active === 'string' && active) return normalizeProxyUrl(active);
  } catch {}
  const list = getProxyList();
  return list[0] || OFFICIAL_GITHUB_URL;
}

/**
 * 设置当前选中的加速代理节点
 */
export function setActiveProxy(proxyUrl: string): void {
  try {
    const clean = normalizeProxyUrl(proxyUrl);
    const prev = readSettings().githubActiveProxy;
    if (prev === clean) return;
    patchSettings({ githubActiveProxy: clean });
    notifyProxyChange();
  } catch {}
}

/**
 * 获取是否开启智能自动测速选优
 */
export function isAutoProbeEnabled(): boolean {
  try {
    const raw = readSettings().githubProxyAutoProbe;
    if (typeof raw === 'boolean') {
      return raw;
    }
  } catch {}
  return true;
}

/**
 * 设置是否开启智能自动测速选优
 */
export function setAutoProbeEnabled(enabled: boolean): void {
  try {
    patchSettings({ githubProxyAutoProbe: Boolean(enabled) });
    notifyProxyChange();
  } catch {}
}

/**
 * 将原始 GitHub 链接拼接为加速代理链接
 */
export function getProxiedUrl(targetUrl: string, proxyUrl?: string): string {
  if (!targetUrl) return '';
  const proxy = proxyUrl || getActiveProxy();
  const cleanProxy = normalizeProxyUrl(proxy);

  // 官方直连：无需添加代理前缀，直接返回原链接
  if (isOfficialProxy(cleanProxy)) {
    return targetUrl;
  }

  // gitclone.com 特殊处理
  if (cleanProxy.includes('gitclone.com')) {
    if (targetUrl.startsWith('https://github.com/')) {
      return `${cleanProxy}github.com/${targetUrl.replace('https://github.com/', '')}`;
    }
    return `${cleanProxy}${targetUrl}`;
  }

  // 标准 ghproxy 格式: https://proxy/https://github.com/...
  return `${cleanProxy}${targetUrl}`;
}

/**
 * 单个代理测速探测
 */
export async function probeProxy(proxyUrl: string, timeoutMs: number = 3500): Promise<ProxyProbeResult> {
  const cleanProxy = normalizeProxyUrl(proxyUrl);
  const isOfficial = isOfficialProxy(cleanProxy);
  const probeTarget = 'https://raw.githubusercontent.com/yanyaoli/byerun-web/main/app/package.json';
  const fullUrl = isOfficial
    ? 'https://api.github.com/repos/yanyaoli/byerun-web/releases/latest'
    : getProxiedUrl(probeTarget, cleanProxy);

  const start = performance.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const res = await fetch(fullUrl, {
      method: 'GET',
      headers: isOfficial
        ? { Accept: 'application/vnd.github.v3+json' }
        : { Range: 'bytes=0-64' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    const latency = Math.round(performance.now() - start);
    if (res.ok || res.status === 206 || res.status === 200 || res.status === 302 || res.status === 304) {
      return { url: cleanProxy, latency, ok: true };
    }
    return { url: cleanProxy, latency: -1, ok: false };
  } catch {
    return { url: cleanProxy, latency: -1, ok: false };
  }
}

/**
 * 探测所有节点
 */
export async function probeAllProxies(list?: string[]): Promise<Record<string, ProxyProbeResult>> {
  const targetList = list || getProxyList();
  const results: Record<string, ProxyProbeResult> = {};

  const promises = targetList.map(async (url) => {
    const r = await probeProxy(url);
    results[url] = r;
  });

  await Promise.all(promises);
  return results;
}
