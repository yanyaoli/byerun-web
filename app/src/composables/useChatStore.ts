import { ref, type Ref } from 'vue';
import { defineStore, storeToRefs } from 'pinia';
import { createDbNamespaceStorage } from '@/utils/storage';
import type { ChatUser } from '@/types/domain';
import type { StickerCachePayload } from './useStickerCache';

const useChatStateStore = defineStore(
  'chatState',
  () => {
    const chatUser: Ref<ChatUser | null> = ref(null);
    const chatUserId: Ref<string | null> = ref(null);
    const chatUnread: Ref<boolean> = ref(false);
    const chatLastSeenAt: Ref<string> = ref('');
    const chatStickerCache: Ref<StickerCachePayload | null> = ref(null);

    const setCachedChatUser = (user: ChatUser | null): void => {
      if (!user || typeof user !== 'object') {
        chatUser.value = null;
        chatUserId.value = null;
        chatLastSeenAt.value = '';
        return;
      }

      chatUser.value = user;
      chatUserId.value =
        user.user_id !== undefined && user.user_id !== null ? String(user.user_id) : null;

      const userSeenAt = String(user.last_seen_at || '').trim();
      if (!userSeenAt) return;

      const nextSeenAt = Date.parse(userSeenAt);
      const currentSeenAt = Date.parse(chatLastSeenAt.value || '');
      if (
        Number.isFinite(nextSeenAt) &&
        nextSeenAt > (Number.isFinite(currentSeenAt) ? currentSeenAt : 0)
      ) {
        chatLastSeenAt.value = userSeenAt;
      }
    };

    const getCachedChatUserId = (): string | null => {
      if (chatUserId.value) return chatUserId.value;
      if (chatUser.value?.user_id !== undefined && chatUser.value?.user_id !== null) {
        chatUserId.value = String(chatUser.value.user_id);
        return chatUserId.value;
      }
      return null;
    };

    const setChatUnread = (value: boolean): void => {
      chatUnread.value = value === true;
    };

    const markChatSeen = (seenAt = new Date().toISOString()): void => {
      const nextSeenAt = String(seenAt || '').trim() || new Date().toISOString();
      const nextSeenAtValue = Date.parse(nextSeenAt);
      const currentSeenAtValue = Date.parse(chatLastSeenAt.value || '');
      const finalSeenAt =
        Number.isFinite(nextSeenAtValue) &&
        nextSeenAtValue >= (Number.isFinite(currentSeenAtValue) ? currentSeenAtValue : 0)
          ? nextSeenAt
          : chatLastSeenAt.value;

      chatUnread.value = false;
      chatLastSeenAt.value = finalSeenAt;

      if (!chatUser.value || typeof chatUser.value !== 'object') return;
      chatUser.value = {
        ...chatUser.value,
        last_seen_at: finalSeenAt,
      };
    };

    const clearChatData = (): void => {
      chatUser.value = null;
      chatUserId.value = null;
      chatUnread.value = false;
      chatLastSeenAt.value = '';
    };

    const setChatStickerCache = (cache: any): void => {
      if (!cache || typeof cache !== 'object') {
        chatStickerCache.value = null;
        return;
      }

      const groups =
        cache.groups && typeof cache.groups === 'object' && Object.keys(cache.groups).length > 0
          ? cache.groups
          : null;

      if (!groups) {
        chatStickerCache.value = null;
        return;
      }

      chatStickerCache.value = {
        version: String(cache.version || ''),
        hash: String(cache.hash || ''),
        updatedAt: Number(cache.updatedAt || Date.now()),
        groups,
      };
    };

    const getChatStickerCache = (): StickerCachePayload | null => {
      const cache = chatStickerCache.value;
      if (!cache || typeof cache !== 'object') return null;
      const groups =
        cache.groups && typeof cache.groups === 'object' && Object.keys(cache.groups).length > 0
          ? cache.groups
          : null;
      if (!groups) return null;
      return {
        version: String(cache.version || ''),
        hash: String(cache.hash || ''),
        updatedAt: Number(cache.updatedAt || 0),
        groups,
      };
    };

    return {
      chatUser,
      chatUserId,
      chatUnread,
      chatLastSeenAt,
      chatStickerCache,
      setCachedChatUser,
      getCachedChatUserId,
      setChatUnread,
      markChatSeen,
      clearChatData,
      setChatStickerCache,
      getChatStickerCache,
    };
  },
  {
    persist: {
      key: 'chat',
      storage: createDbNamespaceStorage('chat'),
      pick: ['chatUser', 'chatUserId', 'chatLastSeenAt', 'chatStickerCache'],
    },
  },
);

export const useChatStore = () => {
  const store = useChatStateStore();
  return {
    ...storeToRefs(store),
    setCachedChatUser: store.setCachedChatUser,
    getCachedChatUserId: store.getCachedChatUserId,
    setChatUnread: store.setChatUnread,
    markChatSeen: store.markChatSeen,
    clearChatData: store.clearChatData,
    setChatStickerCache: store.setChatStickerCache,
    getChatStickerCache: store.getChatStickerCache,
  };
};
