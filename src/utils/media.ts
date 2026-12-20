import { ExtractedFrame, IncidentRecord } from "../types";

const MAX_IMAGE_WIDTH = 1280;
const JPEG_QUALITY = 0.84;
const THUMB_WIDTH = 360;

export function resizeImageElementToDataUrl(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  naturalWidth: number,
  naturalHeight: number,
  maxWidth = MAX_IMAGE_WIDTH,
  quality = JPEG_QUALITY
): { dataUrl: string; mimeType: string } {
  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);
  const scale = safeW > maxWidth ? maxWidth / safeW : 1;
  const targetW = Math.round(safeW * scale);
  const targetH = Math.round(safeH * scale);

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize canvas context for frame capture.");
  }
  ctx.drawImage(source, 0, 0, targetW, targetH);
  const dataUrl = canvas.toDataURL("image/jpeg", quality);
  return { dataUrl, mimeType: "image/jpeg" };
}

export async function fileToOptimizedDataUrl(
  file: File
): Promise<{ dataUrl: string; mimeType: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    return resizeImageElementToDataUrl(
      img,
      img.naturalWidth,
      img.naturalHeight,
      MAX_IMAGE_WIDTH,
      JPEG_QUALITY
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function urlToOptimizedDataUrl(
  url: string
): Promise<{ dataUrl: string; mimeType: string }> {
  const img = await loadImage(url);
  return resizeImageElementToDataUrl(
    img,
    img.naturalWidth,
    img.naturalHeight,
    MAX_IMAGE_WIDTH,
    JPEG_QUALITY
  );
}

export async function createThumbnailFromDataUrl(
  dataUrl: string
): Promise<string> {
  const img = await loadImage(dataUrl);
  return resizeImageElementToDataUrl(
    img,
    img.naturalWidth,
    img.naturalHeight,
    THUMB_WIDTH,
    0.72
  ).dataUrl;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image resource."));
    img.src = src;
  });
}

export function captureVideoFrame(video: HTMLVideoElement): {
  dataUrl: string;
  mimeType: string;
  timeOffsetSec: number;
} {
  if (!video.videoWidth || !video.videoHeight) {
    throw new Error("Video frame is not ready yet.");
  }
  const { dataUrl, mimeType } = resizeImageElementToDataUrl(
    video,
    video.videoWidth,
    video.videoHeight,
    MAX_IMAGE_WIDTH,
    JPEG_QUALITY
  );
  return {
    dataUrl,
    mimeType,
    timeOffsetSec: video.currentTime || 0,
  };
}

export async function extractVideoKeyframes(
  video: HTMLVideoElement,
  count = 4
): Promise<ExtractedFrame[]> {
  const duration = video.duration;
  if (!Number.isFinite(duration) || duration <= 0) {
    const single = captureVideoFrame(video);
    return [
      {
        id: `frame-0`,
        dataUrl: single.dataUrl,
        mimeType: single.mimeType,
        timeOffsetSec: single.timeOffsetSec,
      },
    ];
  }

  const originalTime = video.currentTime;
  const wasPaused = video.paused;
  video.pause();

  const frames: ExtractedFrame[] = [];
  const safeCount = Math.max(1, Math.min(4, count));
  const fractions =
    safeCount === 1
      ? [0.5]
      : Array.from({ length: safeCount }, (_, i) =>
          Math.min(0.95, Math.max(0.05, (i + 0.5) / safeCount))
        );

  for (let i = 0; i < fractions.length; i += 1) {
    const targetTime = Math.min(duration - 0.05, duration * fractions[i]);
    await seekVideo(video, Math.max(0, targetTime));
    const captured = captureVideoFrame(video);
    frames.push({
      id: `frame-${i}-${Math.round(targetTime * 10)}`,
      dataUrl: captured.dataUrl,
      mimeType: captured.mimeType,
      timeOffsetSec: targetTime,
    });
  }

  await seekVideo(video, Math.max(0, Math.min(duration, originalTime)));
  if (!wasPaused) {
    video.play().catch(() => {});
  }
  return frames;
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    let timeoutId = 0;
    const onSeeked = () => {
      window.clearTimeout(timeoutId);
      video.removeEventListener("seeked", onSeeked);
      resolve();
    };
    timeoutId = window.setTimeout(onSeeked, 1500);
    video.addEventListener("seeked", onSeeked);
    video.currentTime = timeSec;
  });
}

export function playAlertChime(severity: "moderate" | "high" | "critical") {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const beeps = severity === "critical" ? 3 : severity === "high" ? 2 : 1;
    const freq = severity === "critical" ? 880 : severity === "high" ? 740 : 587;

    for (let i = 0; i < beeps; i += 1) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.22);
      gain.gain.setValueAtTime(0.001, now + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.22 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.22 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.22);
      osc.stop(now + i * 0.22 + 0.18);
    }

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1000);
  } catch {
    // Ignore audio context autoplay restrictions cleanly
  }
}

export function exportIncidentsCsv(incidents: IncidentRecord[]) {
  const headers = [
    "ID",
    "Timestamp",
    "Camera Zone",
    "Source",
    "Accident Detected",
    "Severity",
    "Confidence %",
    "Incident Type",
    "Status",
    "Summary",
    "Hazards",
    "Recommended Actions",
  ];

  const escapeCsv = (val: unknown) => {
    const str = String(val ?? "");
    return `"${str.replace(/"/g, '""')}"`;
  };

  const rows = incidents.map((item) =>
    [
      item.id,
      item.createdAt,
      item.cameraZone,
      item.sourceLabel,
      item.result.accidentDetected ? "Yes" : "No",
      item.result.severity,
      item.result.confidence,
      item.result.incidentType,
      item.status,
      item.result.summary,
      item.result.hazards.join("; "),
      item.result.recommendedActions.join("; "),
    ]
      .map(escapeCsv)
      .join(",")
  );

  const csv = [headers.map(escapeCsv).join(","), ...rows].join("\n");
  downloadBlob(
    new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    `watchline-incidents-${formatDateSlug()}.csv`
  );
}

export function exportIncidentsJson(incidents: IncidentRecord[]) {
  const payload = incidents.map(({ thumbnailDataUrl: _t, ...rest }) => rest);
  downloadBlob(
    new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }),
    `watchline-incidents-${formatDateSlug()}.json`
  );
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatDateSlug(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function getSeverityMeta(severity: IncidentRecord["result"]["severity"]) {
  switch (severity) {
    case "critical":
      return {
        label: "Critical incident",
        shortLabel: "Critical",
        textClass: "text-[#B91C1C]",
        bgClass: "bg-[#FEF2F2]",
        borderClass: "border-[#FECACA]",
        boxStroke: "#DC2626",
      };
    case "high":
      return {
        label: "High severity",
        shortLabel: "High",
        textClass: "text-[#C2410C]",
        bgClass: "bg-[#FFF7ED]",
        borderClass: "border-[#FED7AA]",
        boxStroke: "#EA580C",
      };
    case "moderate":
      return {
        label: "Moderate incident",
        shortLabel: "Moderate",
        textClass: "text-[#B45309]",
        bgClass: "bg-[#FFFBEB]",
        borderClass: "border-[#FDE68A]",
        boxStroke: "#D97706",
      };
    case "low":
      return {
        label: "Low risk hazard",
        shortLabel: "Low",
        textClass: "text-[#A16207]",
        bgClass: "bg-[#FEFCE8]",
        borderClass: "border-[#FEF08A]",
        boxStroke: "#CA8A04",
      };
    default:
      return {
        label: "No accident detected",
        shortLabel: "Clear",
        textClass: "text-[#15803D]",
        bgClass: "bg-[#F0FDF4]",
        borderClass: "border-[#BBF7D0]",
        boxStroke: "#16A34A",
      };
  }
}

export function getCategoryColor(category: string): string {
  switch (category) {
    case "accident":
      return "#DC2626";
    case "hazard":
      return "#EA580C";
    case "person":
      return "#2563EB";
    default:
      return "#0F172A";
  }
}

export function formatStatusLabel(status: IncidentRecord["status"]): string {
  switch (status) {
    case "dispatched":
      return "Dispatched";
    case "resolved":
      return "Resolved";
    case "false_positive":
      return "False Positive";
    default:
      return "Open";
  }
}
