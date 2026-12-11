"use client";

import { registerMediaAction } from "@/app/admin/(panel)/medios/actions";
import { checkMediaFile } from "./media-rules";
import type { MediaView } from "./media-types";

export type UploadProgress = (fraction: number) => void;

function readDimensions(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      resolve(null);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });
}

function putWithProgress(url: string, file: File, headers: Record<string, string>, onProgress?: UploadProgress) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`S3 ${xhr.status}`)));
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(file);
  });
}

async function viaServer(file: File, onProgress?: UploadProgress) {
  const body = new FormData();
  body.set("file", file);
  const res = await fetch("/api/admin/medios/subir", { method: "POST", body });
  const json = (await res.json().catch(() => ({}))) as { key?: string; width?: number; height?: number; error?: string };
  if (!res.ok || !json.key) throw new Error(json.error ?? "No pudimos subir la imagen.");
  onProgress?.(1);
  return { key: json.key, dims: json.width && json.height ? { width: json.width, height: json.height } : null };
}

/**
 * Sube una imagen: URL prefirmada directa a S3 y, si el navegador no logra el PUT (CORS, red), respaldo a través
 * del servidor. Con PostgreSQL el servidor responde `mode: "server"` y la foto va directo por el servidor (que la
 * convierte a AVIF). Después la registra en la biblioteca.
 */
export async function uploadImage(file: File, onProgress?: UploadProgress): Promise<MediaView> {
  const problem = checkMediaFile(file);
  if (problem) throw new Error(problem);

  const signRes = await fetch("/api/admin/medios/firmar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contentType: file.type, size: file.size }),
  });
  const sign = (await signRes.json().catch(() => ({}))) as {
    mode?: "server";
    key?: string;
    uploadUrl?: string;
    headers?: Record<string, string>;
    error?: string;
  };
  if (!signRes.ok) throw new Error(sign.error ?? "No pudimos preparar la subida.");

  let key: string;
  let dims: { width: number; height: number } | null = null;
  if (sign.mode === "server") {
    ({ key, dims } = await viaServer(file, onProgress));
  } else {
    if (!sign.key || !sign.uploadUrl) throw new Error(sign.error ?? "No pudimos preparar la subida.");
    key = sign.key;
    try {
      await putWithProgress(sign.uploadUrl, file, sign.headers ?? { "Content-Type": file.type }, onProgress);
    } catch {
      ({ key, dims } = await viaServer(file, onProgress));
    }
  }

  dims ??= await readDimensions(file);
  const result = await registerMediaAction({
    key,
    filename: file.name.slice(0, 200),
    ...(dims ?? {}),
  });
  if (!result.ok) throw new Error(result.message);
  return result.media;
}
