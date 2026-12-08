import { StorageProviderFactory } from "./StorageProviderFactory.js";
import type { S3ObjectOptions } from "./S3UploadPolicy.js";

export class FileStorageHelper {
  static list = async (filePath: string) => {
    return await StorageProviderFactory.getDefault().list(filePath);
  };

  // options.public: see S3ObjectOptions. Unset, the object's ACL follows its content type.
  static move = async (oldKey: string, newKey: string, options?: S3ObjectOptions) => {
    await StorageProviderFactory.getDefault().move(oldKey, newKey, options);
  };

  static store = async (key: string, contentType: string, contents: Buffer, options?: S3ObjectOptions) => {
    await StorageProviderFactory.getDefault().store(key, contentType, contents, options);
  };

  static remove = async (key: string) => {
    await StorageProviderFactory.getDefault().remove(key);
  };

  static removeFolder = async (key: string) => {
    await StorageProviderFactory.getDefault().removeFolder!(key);
  };
}
