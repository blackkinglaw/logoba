export interface QueuedAction {
  id: string;
  kind: 'create_order' | 'create_ride' | 'save_kyc' | 'create_product';
  label: string;
  payload: Record<string, unknown>;
  createdAtIso: string;
}

const QUEUE_KEY = 'logoba_offline_queue_v1';
const CACHE_PREFIX = 'logoba_cache_v1_';

export function readOfflineQueue(): QueuedAction[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineAction(action: Omit<QueuedAction, 'id' | 'createdAtIso'>): QueuedAction[] {
  const next: QueuedAction[] = [
    ...readOfflineQueue(),
    {
      ...action,
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAtIso: new Date().toISOString(),
    },
  ];
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(next.slice(-30)));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return next;
}

export function removeQueuedAction(id: string): QueuedAction[] {
  const next = readOfflineQueue().filter((item) => item.id !== id);
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function writeLocalCache<T>(key: string, value: T): void {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

export function readLocalCache<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
