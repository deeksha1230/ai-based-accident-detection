import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Loader2,
  ScanSearch,
  Square,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import { SAMPLE_SCENES } from "../data/samples";
import {
  DetectionResult,
  ExtractedFrame,
  IncidentRecord,
  SampleScene,
  SourceMode,
} from "../types";
import {
  captureVideoFrame,
  createThumbnailFromDataUrl,
  extractVideoKeyframes,
  fileToOptimizedDataUrl,
  playAlertChime,
  urlToOptimizedDataUrl,
} from "../utils/media";
import { AnalysisPanel } from "./AnalysisPanel";
import { BoundingBoxImage } from "./BoundingBoxImage";

interface DetectionWorkspaceProps {
  onRecordScan: (record: IncidentRecord, isAutoSaved?: boolean) => void;
  onScanCompleted: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenIncidentLog: () => void;
}

export const DetectionWorkspace: React.FC<DetectionWorkspaceProps> = ({
  onRecordScan,
  onScanCompleted,
  soundEnabled,
  onToggleSound,
  onOpenIncidentLog,
}) => {
  const [sourceMode, setSourceMode] = useState<SourceMode>("samples");
  const [cameraZone, setCameraZone] = useState<string>(SAMPLE_SCENES[0].zone);
  const [sourceLabel, setSourceLabel] = useState<string>(SAMPLE_SCENES[0].title);
  const [sourceType, setSourceType] = useState<
    "image" | "video" | "camera" | "sample"
  >("sample");

  const [previewImageUrl, setPreviewImageUrl] = useState<string>(
    SAMPLE_SCENES[0].imageUrl
  );
  const [activeSampleId, setActiveSampleId] = useState<string>(
    SAMPLE_SCENES[0].id
  );

  // Video upload state
  const [videoObjectUrl, setVideoObjectUrl] = useState<string | null>(null);
  const [extractedFrames, setExtractedFrames] = useState<ExtractedFrame[]>([]);
  const [selectedFrameIndex, setSelectedFrameIndex] = useState<number>(0);
  const [showStillFrame, setShowStillFrame] = useState<boolean>(false);

  // Live camera state
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [autoScanIntervalSec, setAutoScanIntervalSec] = useState<number>(0);
  const [lastCameraAlert, setLastCameraAlert] = useState<string | null>(null);

  // Analysis state
  const [result, setResult] = useState<DetectionResult | null>(null);
  const [analyzedAt, setAnalyzedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [showBoxes, setShowBoxes] = useState<boolean>(true);
  const [hoveredBoxIndex, setHoveredBoxIndex] = useState<number | null>(null);
  const [savedInLog, setSavedInLog] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadedVideoRef = useRef<HTMLVideoElement | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loadingRef = useRef<boolean>(false);

  loadingRef.current = loading;

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setAutoScanIntervalSec(0);
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
      if (videoObjectUrl) {
        URL.revokeObjectURL(videoObjectUrl);
      }
    };
  }, [stopCameraStream, videoObjectUrl]);

  const startCameraStream = async () => {
    setCameraError(null);
    setLastCameraAlert(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        "Live camera capture is not supported in this browser. Use Upload Media or Sample Feeds instead."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "environment",
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setSourceType("camera");
      setCameraZone("Live Camera Feed");
      setSourceLabel("Webcam Stream");
      setShowStillFrame(false);
      window.setTimeout(() => {
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
          liveVideoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Camera permission denied.";
      setCameraError(
        `Could not start camera: ${message} Check browser permissions or use Upload Media / Sample Feeds.`
      );
    }
  };

  const handleSwitchMode = (mode: SourceMode) => {
    if (mode !== "camera" && cameraActive) {
      stopCameraStream();
    }
    setSourceMode(mode);
    setError(null);
    setLastCameraAlert(null);
    if (mode === "samples" && !activeSampleId) {
      selectSampleScene(SAMPLE_SCENES[0]);
    }
  };

  const selectSampleScene = (scene: SampleScene, autoAnalyze = false) => {
    if (cameraActive) stopCameraStream();
    setSourceMode("samples");
    setActiveSampleId(scene.id);
    setPreviewImageUrl(scene.imageUrl);
    setCameraZone(scene.zone);
    setSourceLabel(scene.title);
    setSourceType("sample");
    setVideoObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setExtractedFrames([]);
    setShowStillFrame(true);
    setResult(null);
    setError(null);
    setSavedInLog(false);
    setHoveredBoxIndex(null);

    if (autoAnalyze) {
      window.setTimeout(() => {
        runImageAnalysis(scene.imageUrl, scene.zone, scene.title, "sample");
      }, 30);
    }
  };

  const archiveIncident = useCallback(
    async (
      detection: DetectionResult,
      frameDataUrl: string,
      zone: string,
      label: string,
      type: IncidentRecord["sourceType"],
      timestamp: string
    ) => {
      try {
        const thumb = await createThumbnailFromDataUrl(frameDataUrl);
        const record: IncidentRecord = {
          id: `INC-${Math.floor(100000 + Math.random() * 900000)}`,
          createdAt: timestamp,
          cameraZone: zone,
          sourceLabel: label,
          sourceType: type,
          thumbnailDataUrl: thumb,
          status: detection.accidentDetected ? "open" : "resolved",
          result: detection,
        };
        onRecordScan(record, true);
        setSavedInLog(true);
      } catch {
        // Ignore thumbnail generation error
      }
    },
    [onRecordScan]
  );

  const runImageAnalysis = useCallback(
    async (
      imageUrlOrData: string,
      zone = cameraZone,
      label = sourceLabel,
      type: IncidentRecord["sourceType"] = sourceType
    ) => {
      if (loadingRef.current) return;
      setLoading(true);
      setError(null);
      setSavedInLog(false);
      setHoveredBoxIndex(null);

      try {
        let payloadDataUrl = imageUrlOrData;
        let mimeType = "image/jpeg";
        if (!imageUrlOrData.startsWith("data:")) {
          const converted = await urlToOptimizedDataUrl(imageUrlOrData);
          payloadDataUrl = converted.dataUrl;
          mimeType = converted.mimeType;
        }

        const response = await fetch("/api/analyze-frame", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: payloadDataUrl,
            mimeType,
            cameraZone: zone,
            sourceLabel: label,
          }),
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Failed to analyze frame.");
        }

        const detection = data.result as DetectionResult;
        const ts = data.analyzedAt || new Date().toISOString();
        setResult(detection);
        setAnalyzedAt(ts);
        setPreviewImageUrl(payloadDataUrl);
        setShowStillFrame(true);
        onScanCompleted();

        if (detection.accidentDetected) {
          if (
            soundEnabled &&
            (detection.severity === "moderate" ||
              detection.severity === "high" ||
              detection.severity === "critical")
          ) {
            playAlertChime(detection.severity);
          }
          if (type === "camera") {
            setLastCameraAlert(
              `${detection.incidentType} (${detection.severity}) detected at ${new Date(ts).toLocaleTimeString()}`
            );
          }
          await archiveIncident(detection, payloadDataUrl, zone, label, type, ts);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not complete frame analysis."
        );
      } finally {
        setLoading(false);
      }
    },
    [
      archiveIncident,
      cameraZone,
      onScanCompleted,
      soundEnabled,
      sourceLabel,
      sourceType,
    ]
  );

  const handleCaptureCameraAndAnalyze = useCallback(async () => {
    const video = liveVideoRef.current;
    if (!video || !cameraActive) return;
    try {
      const captured = captureVideoFrame(video);
      setPreviewImageUrl(captured.dataUrl);
      await runImageAnalysis(
        captured.dataUrl,
        cameraZone || "Live Camera Feed",
        "Live Webcam Capture",
        "camera"
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not capture camera frame."
      );
    }
  }, [cameraActive, cameraZone, runImageAnalysis]);

  useEffect(() => {
    if (!cameraActive || autoScanIntervalSec <= 0) return;
    const timer = window.setInterval(() => {
      if (!loadingRef.current) {
        handleCaptureCameraAndAnalyze();
      }
    }, autoScanIntervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [autoScanIntervalSec, cameraActive, handleCaptureCameraAndAnalyze]);

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setResult(null);
    setSavedInLog(false);
    setHoveredBoxIndex(null);
    setActiveSampleId("");
    if (cameraActive) stopCameraStream();

    if (file.type.startsWith("video/")) {
      if (videoObjectUrl) URL.revokeObjectURL(videoObjectUrl);
      const objUrl = URL.createObjectURL(file);
      setVideoObjectUrl(objUrl);
      setExtractedFrames([]);
      setShowStillFrame(false);
      setSourceMode("upload");
      setSourceType("video");
      setSourceLabel(file.name);
      setCameraZone(file.name.replace(/\.[^.]+$/, ""));
      return;
    }

    if (file.type.startsWith("image/")) {
      try {
        const optimized = await fileToOptimizedDataUrl(file);
        if (videoObjectUrl) {
          URL.revokeObjectURL(videoObjectUrl);
          setVideoObjectUrl(null);
        }
        setExtractedFrames([]);
        setPreviewImageUrl(optimized.dataUrl);
        setShowStillFrame(true);
        setSourceMode("upload");
        setSourceType("image");
        setSourceLabel(file.name);
        setCameraZone(file.name.replace(/\.[^.]+$/, ""));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not process image file."
        );
      }
      return;
    }

    setError(
      "Unsupported file type. Upload a JPG, PNG, WebP image or MP4, WebM, MOV video."
    );
  };

  const handleAnalyzeVideoCurrentFrame = async () => {
    const video = uploadedVideoRef.current;
    if (!video) return;
    try {
      const captured = captureVideoFrame(video);
      setPreviewImageUrl(captured.dataUrl);
      setExtractedFrames([
        {
          id: `single-${Math.round(captured.timeOffsetSec * 10)}`,
          dataUrl: captured.dataUrl,
          mimeType: captured.mimeType,
          timeOffsetSec: captured.timeOffsetSec,
        },
      ]);
      setSelectedFrameIndex(0);
      await runImageAnalysis(
        captured.dataUrl,
        cameraZone,
        `${sourceLabel} @ ${captured.timeOffsetSec.toFixed(1)}s`,
        "video"
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not capture video frame."
      );
    }
  };

  const handleScanVideoTimeline = async () => {
    const video = uploadedVideoRef.current;
    if (!video || loadingRef.current) return;
    setLoading(true);
    setError(null);
    setSavedInLog(false);
    setHoveredBoxIndex(null);

    try {
      const frames = await extractVideoKeyframes(video, 4);
      setExtractedFrames(frames);

      const response = await fetch("/api/analyze-video-sequence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          frames: frames.map((f) => ({
            imageBase64: f.dataUrl,
            mimeType: f.mimeType,
            timeOffsetSec: f.timeOffsetSec,
          })),
          cameraZone,
          sourceLabel,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Video sequence analysis failed.");
      }

      const detection = data.result as DetectionResult;
      const peakIdx =
        typeof detection.impactFrameIndex === "number"
          ? Math.max(0, Math.min(frames.length - 1, detection.impactFrameIndex))
          : 0;
      const peakFrame = frames[peakIdx];
      const ts = data.analyzedAt || new Date().toISOString();

      setSelectedFrameIndex(peakIdx);
      setPreviewImageUrl(peakFrame.dataUrl);
      setShowStillFrame(true);
      setResult(detection);
      setAnalyzedAt(ts);
      onScanCompleted();

      if (detection.accidentDetected) {
        if (
          soundEnabled &&
          (detection.severity === "moderate" ||
            detection.severity === "high" ||
            detection.severity === "critical")
        ) {
          playAlertChime(detection.severity);
        }
        await archiveIncident(
          detection,
          peakFrame.dataUrl,
          cameraZone,
          `${sourceLabel} (${frames.length}-frame scan)`,
          "video",
          ts
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to scan video sequence."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCurrentToLog = async () => {
    if (!result || !previewImageUrl || savedInLog) return;
    await archiveIncident(
      result,
      previewImageUrl,
      cameraZone,
      sourceLabel,
      sourceType,
      analyzedAt || new Date().toISOString()
    );
  };

  const handleSelectTimelineFrame = (index: number) => {
    if (!extractedFrames[index]) return;
    setSelectedFrameIndex(index);
    setPreviewImageUrl(extractedFrames[index].dataUrl);
    setShowStillFrame(true);
  };

  const handlePrimaryAnalyze = () => {
    if (sourceMode === "camera") {
      if (!cameraActive) {
        startCameraStream();
      } else {
        handleCaptureCameraAndAnalyze();
      }
      return;
    }
    if (sourceMode === "upload" && videoObjectUrl && !showStillFrame) {
      handleScanVideoTimeline();
      return;
    }
    if (previewImageUrl) {
      runImageAnalysis(previewImageUrl);
    } else {
      fileInputRef.current?.click();
    }
  };

  const showBoxesOnCurrentFrame =
    showBoxes &&
    Boolean(result) &&
    (!result?.timeline ||
      result.impactFrameIndex === undefined ||
      selectedFrameIndex === result.impactFrameIndex);

  return (
    <div className="space-y-8">
      {/* Main 2-column detection split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(340px,1fr)] lg:items-stretch">
        {/* Left column: Source controls + Viewport */}
        <div className="flex flex-col gap-4">
          {/* Toolbar row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-[#F1F5F9] p-1">
              {(
                [
                  { id: "samples", label: "Sample Feeds", icon: ImageIcon },
                  { id: "upload", label: "Upload Media", icon: Upload },
                  { id: "camera", label: "Live Camera", icon: Camera },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSwitchMode(id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    sourceMode === id
                      ? "bg-white text-[#0F172A] shadow-xs"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowBoxes((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
                title="Toggle detection boxes"
              >
                {showBoxes ? (
                  <Eye className="h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" />
                )}
                Boxes
              </button>
              <button
                type="button"
                onClick={onToggleSound}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
                title="Toggle audio alert chime"
              >
                {soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
                {soundEnabled ? "Sound On" : "Muted"}
              </button>
            </div>
          </div>

          {/* Camera zone metadata row */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5">
            <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-[#64748B]">
              <span className="shrink-0 font-medium text-[#475569]">
                Camera zone
              </span>
              <input
                type="text"
                value={cameraZone}
                onChange={(e) => setCameraZone(e.target.value)}
                placeholder="e.g., Main St & 4th Ave — Cam 01"
                className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-medium text-[#0F172A] transition-colors hover:border-[#E2E8F0] focus:border-[#94A3B8] focus:bg-[#F8FAFC] focus:outline-none"
              />
            </label>

            {sourceMode === "camera" && cameraActive && (
              <div className="flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#15803D]">
                  <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                  Camera live
                </span>
                <select
                  value={autoScanIntervalSec}
                  onChange={(e) =>
                    setAutoScanIntervalSec(Number(e.target.value))
                  }
                  aria-label="Auto-scan interval"
                  className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-xs font-medium text-[#0F172A]"
                >
                  <option value={0}>Auto-scan: Off</option>
                  <option value={5}>Every 5s</option>
                  <option value={10}>Every 10s</option>
                  <option value={15}>Every 15s</option>
                </select>
              </div>
            )}
          </div>

          {/* Live camera alert banner */}
          {lastCameraAlert && sourceMode === "camera" && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#991B1B]">
              <div className="flex items-center gap-2 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#DC2626]" />
                <span>{lastCameraAlert}</span>
              </div>
              <button
                type="button"
                onClick={onOpenIncidentLog}
                className="font-semibold underline hover:text-[#7F1D1D] whitespace-nowrap shrink-0"
              >
                View Log
              </button>
            </div>
          )}

          {/* Primary Media Viewport */}
          <div
            onDragOver={(e) => {
              if (sourceMode === "upload") {
                e.preventDefault();
                setIsDragging(true);
              }
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              if (sourceMode === "upload") {
                e.preventDefault();
                setIsDragging(false);
                handleFileSelected(e.dataTransfer.files[0]);
              }
            }}
            className={`relative overflow-hidden rounded-lg border bg-[#0F172A] ${
              isDragging
                ? "border-[#2563EB] ring-2 ring-[#2563EB]/25"
                : "border-[#E2E8F0]"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
              className="hidden"
              onChange={(e) => {
                handleFileSelected(e.target.files?.[0]);
                e.target.value = "";
              }}
            />

            {sourceMode === "camera" ? (
              cameraActive ? (
                <div className="relative flex aspect-video w-full items-center justify-center bg-[#0F172A]">
                  <video
                    ref={liveVideoRef}
                    playsInline
                    muted
                    autoPlay
                    className="h-full w-full object-contain"
                  />
                  {showBoxes && result?.detections?.length ? (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <span className="absolute bottom-3 left-3 rounded bg-black/70 px-2 py-1 text-[11px] font-medium text-white">
                        Last capture overlay in Inspection Report
                      </span>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-[#F8FAFC] px-6 text-center">
                  <Camera className="h-8 w-8 text-[#64748B]" aria-hidden="true" />
                  <div className="max-w-md">
                    <p className="text-sm font-semibold text-[#0F172A]">
                      Monitor a live camera stream
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                      Start your webcam or USB camera to run manual captures or
                      periodic automated accident checks with optional sound
                      alerts.
                    </p>
                    {cameraError && (
                      <p className="mt-2.5 text-xs font-medium text-[#DC2626]">
                        {cameraError}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={startCameraStream}
                    className="mt-1 inline-flex items-center gap-2 rounded-md bg-[#0F172A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E293B] whitespace-nowrap shrink-0"
                  >
                    <Camera className="h-4 w-4" />
                    Start Camera
                  </button>
                </div>
              )
            ) : sourceMode === "upload" && !videoObjectUrl && sourceType !== "image" ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    fileInputRef.current?.click();
                  }
                }}
                className="flex aspect-video w-full cursor-pointer flex-col items-center justify-center gap-3 bg-[#F8FAFC] px-6 text-center transition-colors hover:bg-[#F1F5F9]"
              >
                <Upload className="h-8 w-8 text-[#64748B]" aria-hidden="true" />
                <div className="max-w-md">
                  <p className="text-sm font-semibold text-[#0F172A]">
                    Drop a traffic image or video clip
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">
                    Supports JPG, PNG, WebP images and MP4, WebM, MOV video
                    files.
                  </p>
                </div>
                <span className="mt-1 rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-medium text-[#0F172A]">
                  Choose File
                </span>
              </div>
            ) : sourceMode === "upload" && videoObjectUrl && !showStillFrame ? (
              <div className="flex aspect-video w-full items-center justify-center bg-[#0F172A]">
                <video
                  ref={uploadedVideoRef}
                  src={videoObjectUrl}
                  controls
                  playsInline
                  className="max-h-[520px] w-full object-contain"
                />
              </div>
            ) : (
              <BoundingBoxImage
                src={previewImageUrl}
                alt={sourceLabel}
                detections={result?.detections}
                showBoxes={showBoxesOnCurrentFrame}
                hoveredBoxIndex={hoveredBoxIndex}
                onHoverBox={setHoveredBoxIndex}
              />
            )}
          </div>

          {/* Video filmstrip when keyframes extracted */}
          {videoObjectUrl && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs text-[#475569]">
                <Film className="h-4 w-4 text-[#0F172A]" />
                <span className="font-medium text-[#0F172A]">
                  {sourceLabel}
                </span>
                {showStillFrame && (
                  <button
                    type="button"
                    onClick={() => setShowStillFrame(false)}
                    className="ml-2 text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap shrink-0"
                  >
                    Return to Video Player
                  </button>
                )}
              </div>

              {extractedFrames.length > 1 && (
                <div className="flex items-center gap-2">
                  {extractedFrames.map((frame, idx) => {
                    const isPeak = result?.impactFrameIndex === idx;
                    const isSelected = showStillFrame && selectedFrameIndex === idx;
                    return (
                      <button
                        key={frame.id}
                        type="button"
                        onClick={() => handleSelectTimelineFrame(idx)}
                        className={`relative overflow-hidden rounded border transition-colors ${
                          isSelected
                            ? "border-[#0F172A] ring-1 ring-[#0F172A]"
                            : isPeak
                              ? "border-[#DC2626]"
                              : "border-[#E2E8F0]"
                        }`}
                        title={`Frame ${idx + 1} at ${frame.timeOffsetSec.toFixed(1)}s`}
                      >
                        <img
                          src={frame.dataUrl}
                          alt={`Keyframe ${idx + 1}`}
                          className="h-10 w-16 object-cover"
                        />
                        <span className="absolute bottom-0 right-0 bg-black/75 px-1 font-mono text-[9px] text-white tabular-nums">
                          {frame.timeOffsetSec.toFixed(0)}s
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {sourceMode === "upload" && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
                >
                  <Upload className="h-4 w-4" />
                  Select File
                </button>
              )}

              {sourceMode === "upload" && videoObjectUrl && (
                <>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleAnalyzeVideoCurrentFrame}
                    className="inline-flex items-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    Analyze Current Frame
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleScanVideoTimeline}
                    className="inline-flex items-center gap-2 rounded-md bg-[#0F172A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E293B] disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ScanSearch className="h-4 w-4" />
                    )}
                    Scan Video Timeline
                  </button>
                </>
              )}

              {sourceMode === "camera" && cameraActive && (
                <>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleCaptureCameraAndAnalyze}
                    className="inline-flex items-center gap-2 rounded-md bg-[#0F172A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E293B] disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ScanSearch className="h-4 w-4" />
                    )}
                    Capture & Analyze
                  </button>
                  <button
                    type="button"
                    onClick={stopCameraStream}
                    className="inline-flex items-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Stop Camera
                  </button>
                </>
              )}

              {!(sourceMode === "upload" && videoObjectUrl) &&
                !(sourceMode === "camera" && cameraActive) &&
                sourceMode !== "camera" && (
                  <button
                    type="button"
                    disabled={loading || !previewImageUrl}
                    onClick={handlePrimaryAnalyze}
                    className="inline-flex items-center gap-2 rounded-md bg-[#0F172A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E293B] disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ScanSearch className="h-4 w-4" />
                    )}
                    Analyze Frame
                  </button>
                )}
            </div>

            <p className="text-xs text-[#64748B]">
              {sourceLabel}
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              Press Analyze to run live AI inspection
            </p>
          </div>
        </div>

        {/* Right column: Structured AI Report */}
        <div className="min-h-[460px]">
          <AnalysisPanel
            result={result}
            loading={loading}
            error={error}
            cameraZone={cameraZone}
            sourceLabel={sourceLabel}
            analyzedAt={analyzedAt}
            hoveredBoxIndex={hoveredBoxIndex}
            onHoverBox={setHoveredBoxIndex}
            onRetry={handlePrimaryAnalyze}
            onSaveToLog={handleSaveCurrentToLog}
            savedInLog={savedInLog}
            onSelectTimelineFrame={handleSelectTimelineFrame}
            selectedFrameIndex={selectedFrameIndex}
          />
        </div>
      </div>

      {/* Sample Camera Feeds Strip */}
      <section className="border-t border-[#E2E8F0] pt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Sample Camera Feeds
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Click any scene to load and immediately run live AI accident
              detection.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SAMPLE_SCENES.map((scene) => {
            const isActive =
              sourceMode === "samples" && activeSampleId === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                disabled={loading}
                onClick={() => selectSampleScene(scene, true)}
                className={`group flex flex-col overflow-hidden rounded-lg border bg-white text-left transition-colors ${
                  isActive
                    ? "border-[#0F172A]"
                    : "border-[#E2E8F0] hover:border-[#94A3B8]"
                } disabled:opacity-60`}
              >
                <div className="relative aspect-video w-full overflow-hidden bg-[#0F172A]">
                  <img
                    src={scene.imageUrl}
                    alt={scene.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                </div>
                <div className="p-3">
                  <div className="text-xs text-[#64748B]">
                    {scene.environment}
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                    {scene.title}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#475569]">
                    {scene.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
