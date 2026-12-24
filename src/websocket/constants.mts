export const CHUNK_STORE_MAX = 1000; // 最多接受同時有 1000 個分片
export const CHUNK_CLEANUP_MS = 60_000; // 60s 逾時尚未完成的 message 會被清
export const MAX_CHUNK_SIZE = 200 * 1024; // 分片 payload 最多 200KiB
