import crypto from "node:crypto";

export interface S3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
  publicUrl: string;
}

export function getS3Config(
  env: Record<string, string | undefined> = process.env
): S3Config | null {
  const endpoint = env.S3_ENDPOINT?.trim().replace(/\/+$/, "");
  const bucket = env.S3_BUCKET?.trim();
  const accessKey = env.S3_ACCESS_KEY?.trim();
  const secretKey = env.S3_SECRET_KEY?.trim();
  if (!endpoint || !bucket || !accessKey || !secretKey) {
    return null;
  }

  const region = env.S3_REGION?.trim() || "us-east-1";
  const publicUrl = (env.S3_PUBLIC_URL?.trim() || `${endpoint}/${bucket}`).replace(
    /\/+$/,
    ""
  );

  return { endpoint, region, bucket, accessKey, secretKey, publicUrl };
}

function hmac(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function sha256Hex(data: string | Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function encodeS3Path(rawPath: string): string {
  return rawPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

export function signS3PutRequest(params: {
  config: S3Config;
  key: string;
  body: Buffer;
  contentType: string;
  now?: Date;
}): { url: string; headers: Record<string, string> } {
  const { config, key, body, contentType, now = new Date() } = params;
  const parsedEndpoint = new URL(config.endpoint);
  const basePath = parsedEndpoint.pathname.replace(/\/+$/, "");
  const cleanKey = key.replace(/^\/+/, "");
  const objectPath = encodeS3Path(`${basePath}/${config.bucket}/${cleanKey}`);
  const url = `${parsedEndpoint.origin}${objectPath}`;

  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body);
  const host = parsedEndpoint.host;

  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";

  const canonicalRequest = [
    "PUT",
    objectPath,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmac(`AWS4${config.secretKey}`, dateStamp);
  const kRegion = hmac(kDate, config.region);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = hmac(kSigning, stringToSign).toString("hex");

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${config.accessKey}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    url,
    headers: {
      "Content-Type": contentType,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      Authorization: authorization,
    },
  };
}

export async function uploadBufferToS3(
  key: string,
  body: Buffer,
  contentType: string
): Promise<string> {
  const config = getS3Config();
  if (!config) {
    throw new Error("S3 storage is not configured");
  }

  const { url, headers } = signS3PutRequest({
    config,
    key,
    body,
    contentType,
  });

  const res = await fetch(url, {
    method: "PUT",
    headers,
    body: new Uint8Array(body),
  });
  if (!res.ok) {
    throw new Error(`Object storage upload failed (${res.status})`);
  }

  return `${config.publicUrl}/${key.replace(/^\/+/, "")}`;
}
