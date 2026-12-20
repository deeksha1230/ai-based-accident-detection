import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  FileText,
  Info,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Siren,
} from "lucide-react";
import { BriefTone, DetectionResult } from "../types";
import { getCategoryColor, getSeverityMeta } from "../utils/media";

interface AnalysisPanelProps {
  result: DetectionResult | null;
  loading: boolean;
  error: string | null;
  cameraZone: string;
  sourceLabel: string;
  analyzedAt: string | null;
  hoveredBoxIndex: number | null;
  onHoverBox: (index: number | null) => void;
  onRetry?: () => void;
  onSaveToLog?: () => void;
  savedInLog?: boolean;
  onSelectTimelineFrame?: (index: number) => void;
  selectedFrameIndex?: number;
}

export const AnalysisPanel: React.FC<AnalysisPanelProps> = ({
  result,
  loading,
  error,
  cameraZone,
  sourceLabel,
  analyzedAt,
  hoveredBoxIndex,
  onHoverBox,
  onRetry,
  onSaveToLog,
  savedInLog = false,
  onSelectTimelineFrame,
  selectedFrameIndex,
}) => {
  const [briefTone, setBriefTone] = useState<BriefTone>("dispatch");
  const [briefText, setBriefText] = useState<string>("");
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showBriefSection, setShowBriefSection] = useState(false);

  const handleGenerateBrief = async (tone: BriefTone) => {
    if (!result) return;
    setBriefTone(tone);
    setShowBriefSection(true);
    setBriefLoading(true);
    setBriefError(null);
    setCopied(false);

    try {
      const response = await fetch("/api/generate-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tone,
          incident: {
            cameraZone,
            sourceLabel,
            analyzedAt: analyzedAt || new Date().toISOString(),
            ...result,
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not generate report brief.");
      }
      setBriefText(data.brief || "");
    } catch (err) {
      setBriefError(
        err instanceof Error ? err.message : "Failed to draft alert brief."
      );
    } finally {
      setBriefLoading(false);
    }
  };

  const handleCopyBrief = async () => {
    if (!briefText) return;
    try {
      await navigator.clipboard.writeText(briefText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setBriefError("Clipboard permission denied. Select the text to copy.");
    }
  };

  if (loading) {
    return (
      <div className="flex h-full flex-col rounded-lg border border-[#E2E8F0] bg-white p-6">
        <div className="flex items-center gap-2.5 text-sm font-medium text-[#0F172A]">
          <Loader2 className="h-4 w-4 animate-spin text-[#0F172A]" />
          <span>Analyzing visual scene for accidents and hazards…</span>
        </div>
        <div className="mt-6 space-y-4">
          <div className="h-16 animate-pulse rounded-md bg-[#F1F5F9]" />
          <div className="h-4 w-3/4 animate-pulse rounded bg-[#F1F5F9]" />
          <div className="h-4 w-full animate-pulse rounded bg-[#F1F5F9]" />
          <div className="h-4 w-5/6 animate-pulse rounded bg-[#F1F5F9]" />
          <div className="pt-2">
            <div className="h-24 animate-pulse rounded-md bg-[#F1F5F9]" />
          </div>
          <div className="h-28 animate-pulse rounded-md bg-[#F1F5F9]" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full flex-col justify-center rounded-lg border border-[#FECACA] bg-white p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626]" />
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold text-[#0F172A]">
              Analysis could not be completed
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
              {error}
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-4 inline-flex items-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-4 w-4" />
                Retry Analysis
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="flex h-full flex-col justify-center rounded-lg border border-[#E2E8F0] bg-white p-6">
        <div className="max-w-sm">
          <ShieldAlert className="h-7 w-7 text-[#64748B]" aria-hidden="true" />
          <h3 className="mt-4 text-base font-semibold text-[#0F172A]">
            Inspection report ready
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            Select one of the sample camera scenes below, upload a traffic photo
            or video clip, or open your live camera. Then run analysis to
            detect collisions, hazards, bounding boxes, and dispatch steps.
          </p>
          <div className="mt-6 space-y-2 border-t border-[#E2E8F0] pt-4 text-xs text-[#64748B]">
            <p>Checks for collisions, guardrail runoffs, debris, and aisle blockages.</p>
            <p>Returns normalized bounding boxes and emergency unit recommendations.</p>
            <p>Supports multi-frame video clips for before, impact, and aftermath tracking.</p>
          </div>
        </div>
      </div>
    );
  }

  const sev = getSeverityMeta(result.severity);
  const serviceEntries = [
    { key: "police", label: "Police", active: result.emergencyServices.police },
    {
      key: "ambulance",
      label: "Ambulance",
      active: result.emergencyServices.ambulance,
    },
    {
      key: "fireRescue",
      label: "Fire & Rescue",
      active: result.emergencyServices.fireRescue,
    },
    {
      key: "towService",
      label: "Tow Service",
      active: result.emergencyServices.towService,
    },
    {
      key: "highwayPatrol",
      label: "Highway Patrol",
      active: result.emergencyServices.highwayPatrol,
    },
  ];
  const recommendedServices = serviceEntries.filter((s) => s.active);

  return (
    <div className="flex h-full flex-col rounded-lg border border-[#E2E8F0] bg-white">
      {/* Severity Header */}
      <div
        className={`rounded-t-lg border-b px-5 py-4 ${sev.bgClass} ${sev.borderClass}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            {result.accidentDetected ? (
              <Siren
                className={`mt-0.5 h-5 w-5 shrink-0 ${sev.textClass}`}
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className={`mt-0.5 h-5 w-5 shrink-0 ${sev.textClass}`}
                aria-hidden="true"
              />
            )}
            <div className="min-w-0">
              <div className={`text-xs font-semibold ${sev.textClass}`}>
                {sev.label}
              </div>
              <h3 className="mt-0.5 text-lg font-semibold leading-snug text-[#0F172A]">
                {result.incidentType}
              </h3>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <div className="text-[11px] text-[#64748B]">Confidence</div>
            <div className="font-mono text-base font-semibold text-[#0F172A] tabular-nums">
              {result.confidence}%
            </div>
          </div>
        </div>
      </div>

      {/* Scrollable Report Body */}
      <div className="flex-1 divide-y divide-[#E2E8F0] overflow-y-auto px-5">
        {/* Summary */}
        <section className="py-4">
          <p className="text-sm leading-relaxed text-[#1E293B]">
            {result.summary}
          </p>
          <p className="mt-2 text-xs text-[#64748B]">
            {result.sceneConditions}
            {analyzedAt ? (
              <>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums">
                  {new Date(analyzedAt).toLocaleTimeString()}
                </span>
              </>
            ) : null}
          </p>
        </section>

        {/* Video Timeline (when multi-frame sequence) */}
        {result.timeline && result.timeline.length > 0 && (
          <section className="py-4">
            <h4 className="text-xs font-semibold text-[#0F172A]">
              Video Sequence Progression
            </h4>
            <div className="mt-2.5 space-y-1.5">
              {result.timeline.map((item) => {
                const isPeak = result.impactFrameIndex === item.frameIndex;
                const isSelected = selectedFrameIndex === item.frameIndex;
                return (
                  <button
                    key={item.frameIndex}
                    type="button"
                    onClick={() => onSelectTimelineFrame?.(item.frameIndex)}
                    className={`flex w-full items-start gap-3 rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? "border-[#0F172A] bg-[#F8FAFC]"
                        : "border-[#E2E8F0] hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <span className="font-mono font-semibold text-[#0F172A] tabular-nums shrink-0">
                      F{item.frameIndex + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 font-medium text-[#334155]">
                        <span className="capitalize">{item.stage}</span>
                        {isPeak && (
                          <span className="text-[#DC2626]">· Peak frame</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[#475569]">
                        {item.observation}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Hazards */}
        {result.hazards.length > 0 && (
          <section className="py-4">
            <h4 className="text-xs font-semibold text-[#0F172A]">
              Observed Hazards
            </h4>
            <ul className="mt-2 space-y-1.5 text-sm text-[#334155]">
              {result.hazards.map((hazard, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <Info
                    className="mt-1 h-3.5 w-3.5 shrink-0 text-[#EA580C]"
                    aria-hidden="true"
                  />
                  <span>{hazard}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Detected Bounding Boxes Interactive Legend */}
        {result.detections.length > 0 && (
          <section className="py-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-[#0F172A]">
                Localized Objects ({result.detections.length})
              </h4>
              <span className="text-[11px] text-[#64748B]">
                Hover to highlight
              </span>
            </div>
            <div className="mt-2 divide-y divide-[#F1F5F9]">
              {result.detections.map((det, idx) => {
                const color = getCategoryColor(det.category);
                const isActive = hoveredBoxIndex === idx;
                return (
                  <div
                    key={`${det.label}-${idx}`}
                    onMouseEnter={() => onHoverBox(idx)}
                    onMouseLeave={() => onHoverBox(null)}
                    className={`flex cursor-default items-center justify-between py-1.5 text-xs transition-colors ${
                      isActive ? "bg-[#F8FAFC]" : ""
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2 pr-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium text-[#0F172A]">
                        {det.label}
                      </span>
                    </div>
                    <span className="shrink-0 capitalize text-[#64748B]">
                      {det.category}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Involved Objects Table */}
        {result.involvedObjects.length > 0 && (
          <section className="py-4">
            <h4 className="text-xs font-semibold text-[#0F172A]">
              Involved Entities
            </h4>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                    <th className="py-1.5 pr-3 font-medium">Type</th>
                    <th className="py-1.5 px-2 text-right font-medium">Qty</th>
                    <th className="py-1.5 pl-3 font-medium">Condition</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {result.involvedObjects.map((obj, idx) => (
                    <tr key={idx}>
                      <td className="py-2 pr-3 font-medium text-[#0F172A]">
                        {obj.label}
                      </td>
                      <td className="py-2 px-2 text-right font-mono text-[#334155] tabular-nums">
                        {obj.count}
                      </td>
                      <td className="py-2 pl-3 text-[#475569]">
                        {obj.condition}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Recommended Emergency Units & Actions */}
        <section className="py-4">
          <h4 className="text-xs font-semibold text-[#0F172A]">
            Response & Dispatch
          </h4>
          <p className="mt-1.5 text-xs text-[#475569]">
            {recommendedServices.length > 0 ? (
              <>
                <span className="font-medium text-[#0F172A]">
                  Units to notify:{" "}
                </span>
                {recommendedServices.map((s) => s.label).join(" · ")}
              </>
            ) : (
              "No emergency units required based on visible evidence."
            )}
          </p>
          {result.recommendedActions.length > 0 && (
            <ol className="mt-2.5 list-decimal space-y-1 pl-4 text-sm text-[#334155]">
              {result.recommendedActions.map((action, idx) => (
                <li key={idx}>{action}</li>
              ))}
            </ol>
          )}
        </section>

        {/* Alert Brief Generator */}
        <section className="py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-[#0F172A]">
              Alert Brief Draft
            </h4>
            <div className="flex items-center gap-1 rounded-md bg-[#F1F5F9] p-0.5">
              {(
                [
                  { id: "dispatch", label: "Dispatch" },
                  { id: "safety", label: "Safety" },
                  { id: "insurance", label: "Claim" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleGenerateBrief(tab.id)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    showBriefSection && briefTone === tab.id
                      ? "bg-white text-[#0F172A] shadow-xs"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {!showBriefSection ? (
            <button
              type="button"
              onClick={() => handleGenerateBrief("dispatch")}
              className="mt-2.5 inline-flex items-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5" />
              Draft Dispatch Brief
            </button>
          ) : briefLoading ? (
            <div className="mt-2.5 flex items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#475569]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Drafting {briefTone} brief…
            </div>
          ) : briefError ? (
            <p className="mt-2.5 text-xs text-[#DC2626]">{briefError}</p>
          ) : (
            <div className="mt-2.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#1E293B]">
                {briefText}
              </pre>
              <div className="mt-2.5 flex justify-end">
                <button
                  type="button"
                  onClick={handleCopyBrief}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <ClipboardCopy className="h-3.5 w-3.5" />
                      Copy Text
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Footer Actions */}
      {onSaveToLog && (
        <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 rounded-b-lg">
          <span className="text-xs text-[#475569]">
            {savedInLog ? "Saved in Incident Log" : "Not yet archived"}
          </span>
          <button
            type="button"
            onClick={onSaveToLog}
            disabled={savedInLog}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              savedInLog
                ? "border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] cursor-default"
                : "bg-[#0F172A] text-white hover:bg-[#1E293B]"
            }`}
          >
            {savedInLog ? "Archived" : "Save to Log"}
          </button>
        </div>
      )}
    </div>
  );
};
