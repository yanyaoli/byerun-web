import { patchDbNamespace, readDbNamespace, writeDbNamespace } from '@/utils/storage';

const RUNTIME_TOKEN_KEY = '__unirun_runtime_token__';

export const setRuntimeToken = (token: string): void => {
  if (typeof window === 'undefined') return;
  (window as any)[RUNTIME_TOKEN_KEY] = token || '';
};

export const getSessionToken = (): string => {
  if (typeof window !== 'undefined' && (window as any)[RUNTIME_TOKEN_KEY]) {
    return (window as any)[RUNTIME_TOKEN_KEY];
  }
  if (typeof window === 'undefined') return '';

  const appState = readDbNamespace<Record<string, any>>('app');
  return appState?.userInfo?.oauthToken?.token || '';
};

export const clearAuthSessionStorage = (): void => {
  if (typeof window === 'undefined') return;
  (window as any)[RUNTIME_TOKEN_KEY] = '';

  patchDbNamespace('app', {
    userInfo: null,
    runInfo: null,
    runStandard: null,
    activityInfo: null,
  });
  writeDbNamespace('chat', null);
};
