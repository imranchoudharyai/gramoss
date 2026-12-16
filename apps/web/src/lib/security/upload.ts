import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getS3Config, uploadBufferToS3 } from "./s3";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export interface ValidatedUpload {
  extension: string;
  mediaType: "IMAGE" | "VIDEO" | "AUDIO";
  mimeType: string;
}

export function inspectMagicBytes(buf: Buffer): ValidatedUpload | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { extension: "jpg", mediaType: "IMAGE", mimeType: "image/jpeg" };
  }
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { extension: "png", mediaType: "IMAGE", mimeType: "image/png" };
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { extension: "webp", mediaType: "IMAGE", mimeType: "image/webp" };
  }
  // WAV: RIFF....WAVE
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WAVE"
  ) {
    return { extension: "wav", mediaType: "AUDIO", mimeType: "audio/wav" };
  }
  // OGG: OggS
  if (buf.subarray(0, 4).toString("ascii") === "OggS") {
    return { extension: "ogg", mediaType: "AUDIO", mimeType: "audio/ogg" };
  }
  // WebM audio/video (EBML header: 1A 45 DF A3)
  if (
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  ) {
    return { extension: "webm", mediaType: "AUDIO", mimeType: "audio/webm" };
  }
  // MP4 / MOV: ....ftyp
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") {
    return { extension: "mp4", mediaType: "VIDEO", mimeType: "video/mp4" };
  }
  return null;
}

export async function saveValidatedUpload(file: File): Promise<{
  url: string;
  mediaType: "IMAGE" | "VIDEO" | "AUDIO";
}> {
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const inspected = inspectMagicBytes(buffer);
  if (!inspected) {
    throw new Error("Unsupported or invalid media file signature");
  }

  const maxSize = inspected.mediaType === "VIDEO" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (buffer.length > maxSize) {
    throw new Error(
      `File exceeds maximum size (${inspected.mediaType === "VIDEO" ? "50MB" : "10MB"})`
    );
  }

  const filename = `${crypto.randomUUID()}.${inspected.extension}`;

  if (getS3Config()) {
    const url = await uploadBufferToS3(filename, buffer, inspected.mimeType);
    return {
      url,
      mediaType: inspected.mediaType,
    };
  }

  const uploadsDir = path.join(process.cwd(), "public", "uploads");
  await fs.mkdir(uploadsDir, { recursive: true });
  await fs.writeFile(path.join(uploadsDir, filename), buffer);

  return {
    url: `/uploads/${filename}`,
    mediaType: inspected.mediaType,
  };
}
