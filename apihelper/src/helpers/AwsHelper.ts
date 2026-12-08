import { S3Client, S3ClientConfig, GetObjectCommand, PutObjectCommand, DeleteObjectCommand, CopyObjectCommand, ListObjectsV2Command, ListObjectsV2Output, ObjectCannedACL } from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { EnvironmentBase } from "./EnvironmentBase.js";
import { SSMClient, GetParameterCommand } from "@aws-sdk/client-ssm";
import { buildS3UploadPolicy, inferContentTypeFromKey, s3ObjectAcl, S3ObjectOptions } from "./S3UploadPolicy.js";

export class AwsHelper {

  private static _ssm: SSMClient;

  private static ssm(): SSMClient {
    if (!this._ssm) this._ssm = new SSMClient({ region: process.env.AWS_REGION || "us-east-2" });
    return this._ssm;
  }

  /**
   * Pulls from AWS SSM Parameter Store. A burst of cold starts gets throttled by SSM; one failed
   * read used to come back as "" and leave that container with no connection string for every
   * request it ever served. Retry with backoff, and say which parameter failed when giving up.
   */
  static async readParameter(
    parameterName: string,
    send: (command: GetParameterCommand) => Promise<{ Parameter?: { Value?: string } } | undefined> = (command) => this.ssm().send(command),
    options: { attempts?: number; baseDelayMs?: number } = {}
  ): Promise<string> {
    const attempts = Math.max(1, options.attempts ?? 4);
    const baseDelayMs = options.baseDelayMs ?? 200;
    let lastError: unknown;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        const response = await send(new GetParameterCommand({ Name: parameterName, WithDecryption: true }));
        return response?.Parameter?.Value || "";
      } catch (e) {
        // A parameter that does not exist is an answer, not a fault: retrying it only delays the cold start.
        if ((e as { name?: string })?.name === "ParameterNotFound") return "";
        lastError = e;
        if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, baseDelayMs * 2 ** (attempt - 1)));
      }
    }
    const err = lastError as { name?: string; message?: string } | undefined;
    console.error(`AwsHelper.readParameter failed for ${parameterName} after ${attempts} attempts: ${err?.name || "Error"}: ${err?.message || String(lastError)}`);
    return "";
  }

  private static _client: S3Client;

  private static getS3Config(): S3ClientConfig {
    const config: S3ClientConfig = {};
    if (process.env.S3_ENDPOINT) {
      config.endpoint = process.env.S3_ENDPOINT;
      config.forcePathStyle = true;
    }
    return config;
  }

  private static getClient(): S3Client {
    if (!this._client) {
      this._client = new S3Client(this.getS3Config());
    }
    return this._client;
  }

  static async S3PresignedUrl(key: string, contentType?: string, size?: number, options?: S3ObjectOptions): Promise<{url: string, fields: Record<string, string>, key: string}> {
    if (key.startsWith("/")) key = key.substring(1);
    const policy = buildS3UploadPolicy({ key, contentType, size, public: options?.public });
    const { url, fields } = await createPresignedPost(this.getClient(), {
      Bucket: EnvironmentBase.s3Bucket,
      Key: key,
      Conditions: policy.conditions as any,
      Fields: { "Content-Type": policy.contentType, ...(policy.acl ? { acl: policy.acl } : {}) },
      Expires: 3600
    });
    return { url, fields, key };
  }

  static async S3Upload(key: string, contentType: string, contents: Buffer, options?: S3ObjectOptions): Promise<void> {
    if (key.startsWith("/")) key = key.substring(1);
    const resolvedType = contentType || inferContentTypeFromKey(key);
    const acl = s3ObjectAcl(resolvedType, options);
    const command = new PutObjectCommand({
      Bucket: EnvironmentBase.s3Bucket,
      Key: key,
      Body: contents,
      ContentType: resolvedType || undefined,
      ...(acl ? { ACL: acl as ObjectCannedACL } : {})
    });
    await this.getClient().send(command);
  }

  static async S3Remove(key: string): Promise<void> {
    if (key.startsWith("/")) key = key.substring(1);
    const command = new DeleteObjectCommand({
      Bucket: EnvironmentBase.s3Bucket,
      Key: key
    });
    await this.getClient().send(command);
  }

  static async S3Rename(oldKey: string, newKey: string, options?: S3ObjectOptions): Promise<void> {
    console.log(`Renaming: ${oldKey} to ${newKey}`);
    await this.S3Copy(oldKey, newKey, options);
    await this.S3Remove(oldKey);
  }

  static S3Move(oldKey: string, newKey: string, options?: S3ObjectOptions): Promise<void> {
    return this.S3Rename(oldKey, newKey, options);
  }

  static async S3Copy(oldKey: string, newKey: string, options?: S3ObjectOptions): Promise<void> {
    if (oldKey.startsWith("/")) oldKey = oldKey.substring(1);
    if (newKey.startsWith("/")) newKey = newKey.substring(1);
    const acl = s3ObjectAcl(inferContentTypeFromKey(newKey), options);
    const command = new CopyObjectCommand({
      Bucket: EnvironmentBase.s3Bucket,
      CopySource: `/${EnvironmentBase.s3Bucket}/${oldKey}`,
      Key: newKey,
      ...(acl ? { ACL: acl as ObjectCannedACL } : {})
    });
    await this.getClient().send(command);
  }

  static async S3List(path: string): Promise<string[]> {
    return this.S3ListMultiPage(this.getClient(), EnvironmentBase.s3Bucket, path);
  }

  static async S3ListMultiPage(s3: S3Client, bucket: string, path: string): Promise<string[]> {
    const result: string[] = [];
    let continuationToken: string | undefined;

    do {
      const { Contents, NextContinuationToken } = await this.S3ListManual(s3, bucket, path, continuationToken);
      result.push(...(Contents?.map((item) => item.Key).filter((key): key is string => key !== undefined) || []));
      continuationToken = NextContinuationToken;
    } while (continuationToken);

    return result;
  }

  private static async S3ListManual(s3: S3Client, bucket: string, path: string, continuationToken?: string): Promise<ListObjectsV2Output> {
    const command = new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: path,
      MaxKeys: 10000,
      ContinuationToken: continuationToken
    });
    return s3.send(command);
  }

  static async S3Read(key: string): Promise<string | null> {
    try {
      const command = new GetObjectCommand({
        Bucket: EnvironmentBase.s3Bucket,
        Key: key
      });
      const response = await this.getClient().send(command);
      return (await response.Body?.transformToString()) ?? null;
    } catch (error: any) {
      const code = error?.name || error?.Code || error?.code;
      if (code === "NoSuchKey" || error?.$metadata?.httpStatusCode === 404) return null;
      console.error("Error reading from S3:", error);
      return null;
    }
  }

}
