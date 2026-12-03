import { createLocalStorage, createR2Client, createR2Storage } from "../utils/storage";
import { r2, storageDir } from "./env";

// Đủ biến R2_*: dùng R2, không ghi gì ra đĩa; không có: đĩa (STORAGE_DIR)
export const storage = r2 ? createR2Storage({ root: storageDir, bucket: r2.bucket, client: createR2Client(r2) }) : createLocalStorage(storageDir);
