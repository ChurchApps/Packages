import type { S3ObjectOptions } from "./S3UploadPolicy.js";

export interface PresignedPostData {
  url: string;
  fields: Record<string, string>;
  key: string;
  method?: "POST" | "PUT";
  headers?: Record<string, string>;
  rawBody?: boolean;
  chunkSize?: number;
  externalIdField?: string;
}

export interface StorageQuota {
  usedBytes: number;
  quotaBytes: number;
}

export interface IStorageProvider {
  readonly name: string;
  // options.public asks for a publicly readable object; providers without per-object ACLs may ignore it.
  store(key: string, contentType: string, contents: Buffer, options?: S3ObjectOptions): Promise<string>;
  getUploadUrl(key: string, contentType: string, size: number, options?: S3ObjectOptions): Promise<PresignedPostData | null>;
  confirmUpload?(key: string): Promise<void>;
  remove(key: string): Promise<void>;
  removeFolder?(key: string): Promise<void>;
  list(prefix: string): Promise<string[]>;
  move(oldKey: string, newKey: string, options?: S3ObjectOptions): Promise<void>;
  getQuota?(churchId: string): Promise<StorageQuota | null>;
  // BYOS providers: key is the provider-native locator (files.externalId); mints a short-lived direct link
  getDownloadUrl?(key: string): Promise<string | null>;
}
