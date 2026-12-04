import {
  isPlainObject,
  patchSettings,
  readDbNamespace,
  readSettings,
  writeDbNamespace,
} from './storage';

/**
 * 一次性历史 localStorage 键迁移脚本。
 *
 * 后续若确认老用户已基本完成升级，可直接删除本文件并移除 main.ts 首行的
 * `import '@/utils/storageMigration';` 即可，不影响其它业务代码。
 */
const LEGACY_SETTINGS_KEYS = [
  'byerun.server_source_type',
  'byerun.server_custom_url',
  'byerun.theme_preference',
  'byerun.theme',
  'byerun:github_proxies',
  'byerun:github_active_proxy',
  'byerun:github_proxy_auto_probe',
] as const;

const LEGACY_DB_KEY_MAP: ReadonlyArray<[legacyKey: string, namespace: string]> = [
  ['byerun.app_state', 'app'],
  ['byerun.chat_state', 'chat'],
  ['byerun.autorun_state', 'autorun'],
  ['byerun.custom_maps', 'customMaps'],
];

const LEGACY_DELETE_KEYS = [
  'chat_stickers_cache',
  'chat_stickers_hash',
  'chat_sticker_version',
  'byerun.chat_api_base_url_override',
] as const;

function parseLegacyJsonObject(storage: Storage, key: string): Record<string, any> | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isPlainObject(parsed) && Object.keys(parsed).length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function runStorageMigration(): void {
  if (typeof window === 'undefined') return;

  let storage: Storage | null = null;
  try {
    storage = window.localStorage ?? null;
  } catch {
    return;
  }
  if (!storage) return;

  try {
    const settings = readSettings();
    const settingsPatch: Record<string, any> = {};

    const legacySourceType = storage.getItem('byerun.server_source_type');
    if (settings.serverSourceType === undefined && legacySourceType) {
      settingsPatch.serverSourceType = legacySourceType;
    }

    const legacyCustomUrl = storage.getItem('byerun.server_custom_url');
    if (
      settings.serverCustomUrl === undefined &&
      legacyCustomUrl !== null &&
      legacyCustomUrl !== ''
    ) {
      settingsPatch.serverCustomUrl = legacyCustomUrl;
    }

    const legacyThemePref = storage.getItem('byerun.theme_preference');
    const legacyTheme = storage.getItem('byerun.theme');
    if (settings.themePreference === undefined) {
      if (legacyThemePref === 'auto' || legacyThemePref === 'light' || legacyThemePref === 'dark') {
        settingsPatch.themePreference = legacyThemePref;
      } else if (legacyTheme === 'light' || legacyTheme === 'dark') {
        settingsPatch.themePreference = legacyTheme;
      }
    }

    const legacyProxies = storage.getItem('byerun:github_proxies');
    if (settings.githubProxies === undefined && legacyProxies) {
      try {
        const parsedProxies = JSON.parse(legacyProxies);
        if (Array.isArray(parsedProxies) && parsedProxies.length > 0) {
          settingsPatch.githubProxies = parsedProxies;
        }
      } catch {}
    }

    const legacyActiveProxy = storage.getItem('byerun:github_active_proxy');
    if (settings.githubActiveProxy === undefined && legacyActiveProxy) {
      settingsPatch.githubActiveProxy = legacyActiveProxy;
    }

    const legacyAutoProbe = storage.getItem('byerun:github_proxy_auto_probe');
    if (settings.githubProxyAutoProbe === undefined && legacyAutoProbe !== null) {
      settingsPatch.githubProxyAutoProbe = legacyAutoProbe === 'true';
    }

    if (Object.keys(settingsPatch).length > 0) {
      patchSettings(settingsPatch);
    }

    for (const [legacyKey, namespace] of LEGACY_DB_KEY_MAP) {
      if (readDbNamespace(namespace) !== null) continue;
      const parsed = parseLegacyJsonObject(storage, legacyKey);
      if (parsed) {
        writeDbNamespace(namespace, parsed);
      }
    }

    for (const key of LEGACY_SETTINGS_KEYS) {
      storage.removeItem(key);
    }
    for (const [legacyKey] of LEGACY_DB_KEY_MAP) {
      storage.removeItem(legacyKey);
    }
    for (const key of LEGACY_DELETE_KEYS) {
      storage.removeItem(key);
    }

    const clubCoordKeys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith('club_coords_')) {
        clubCoordKeys.push(key);
      }
    }
    for (const key of clubCoordKeys) {
      storage.removeItem(key);
    }
  } catch {
    // 隐私模式或配额异常时静默跳过
  }
}

runStorageMigration();
