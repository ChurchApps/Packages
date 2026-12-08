---
"@churchapps/apihelper": minor
---

Add an opt-in `{ public: true }` option to the S3 upload, copy and presign helpers (`buildS3UploadPolicy`, `buildPresignedPostConditions`, `s3ObjectAcl`, `AwsHelper.S3PresignedUrl`/`S3Upload`/`S3Copy`/`S3Move`/`S3Rename`, `ChurchAppsStorageProvider.store`/`getUploadUrl`/`move`, `FileStorageHelper.store`/`move`). With it the object is `public-read` whatever its content type, and the presigned POST policy carries the `acl` condition; Content-Type stays pinned. Without it nothing changes: only allowlisted media types are public and a client-supplied ACL is still ignored. For servers that already serve these files by public URL, such as lesson files.
