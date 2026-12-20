import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Search,
  Siren,
  Trash2,
  X,
} from "lucide-react";
import { IncidentRecord, IncidentStatus } from "../types";
import {
  exportIncidentsCsv,
  exportIncidentsJson,
  formatTimestamp,
  getSeverityMeta,
} from "../utils/media";
import { AnalysisPanel } from "./AnalysisPanel";
import { BoundingBoxImage } from "./BoundingBoxImage";

interface IncidentLogViewProps {
  incidents: IncidentRecord[];
  onUpdateStatus: (id: string, status: IncidentStatus) => void;
  onUpdateNotes: (id: string, notes: string) => void;
  onDeleteIncident: (id: string) => void;
  onGoToDetect: () => void;
}

type SeverityFilter = "all" | "high_critical" | "moderate" | "low_clear";

export const IncidentLogView: React.FC<IncidentLogViewProps> = ({
  incidents,
  onUpdateStatus,
  onUpdateNotes,
  onDeleteIncident,
  onGoToDetect,
}) => {
  const [query, setQuery] = useState("");
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredBoxIndex, setHoveredBoxIndex] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return incidents.filter((item) => {
      if (severityFilter === "high_critical") {
        if (
          item.result.severity !== "high" &&
          item.result.severity !== "critical"
        ) {
          return false;
        }
      } else if (severityFilter === "moderate") {
        if (item.result.severity !== "moderate") return false;
      } else if (severityFilter === "low_clear") {
        if (
          item.result.severity !== "low" &&
          item.result.severity !== "none"
        ) {
          return false;
        }
      }

      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.cameraZone.toLowerCase().includes(q) ||
        item.sourceLabel.toLowerCase().includes(q) ||
        item.result.incidentType.toLowerCase().includes(q) ||
        item.result.summary.toLowerCase().includes(q)
      );
    });
  }, [incidents, query, severityFilter]);

  const selected = useMemo(
    () => incidents.find((i) => i.id === selectedId) || null,
    [incidents, selectedId]
  );

  if (incidents.length === 0) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-6 text-center">
        <CheckCircle2 className="h-8 w-8 text-[#64748B]" aria-hidden="true" />
        <h2 className="mt-4 text-base font-semibold text-[#0F172A]">
          No incidents logged yet
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-[#475569]">
          Run an accident scan on any sample feed, uploaded photo, video clip,
          or live camera. Detected events and archived scans will appear here
          with exportable records.
        </p>
        <button
          type="button"
          onClick={onGoToDetect}
          className="mt-5 rounded-md bg-[#0F172A] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E293B] whitespace-nowrap shrink-0"
        >
          Go to Live Detection
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Filter & Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search zone, type, or ID…"
              className="w-64 rounded-md border border-[#CBD5E1] bg-white py-1.5 pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#F1F5F9] p-1">
            {(
              [
                { id: "all", label: "All" },
                { id: "high_critical", label: "High / Critical" },
                { id: "moderate", label: "Moderate" },
                { id: "low_clear", label: "Low / Clear" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSeverityFilter(tab.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  severityFilter === tab.id
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportIncidentsCsv(filtered)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => exportIncidentsJson(filtered)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {/* High-density Incidents Table */}
      <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 pl-4 pr-3">Frame</th>
                <th className="py-2.5 px-3">ID & Time</th>
                <th className="py-2.5 px-3">Camera Zone</th>
                <th className="py-2.5 px-3">Classification</th>
                <th className="py-2.5 px-3">Severity</th>
                <th className="py-2.5 px-3 text-right">Conf.</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filtered.map((item) => {
                const sev = getSeverityMeta(item.result.severity);
                return (
                  <tr
                    key={item.id}
                    onClick={() => {
                      setSelectedId(item.id);
                      setHoveredBoxIndex(null);
                    }}
                    className="cursor-pointer transition-colors hover:bg-[#F8FAFC]"
                  >
                    <td className="py-2.5 pl-4 pr-3">
                      <img
                        src={item.thumbnailDataUrl}
                        alt={item.cameraZone}
                        className="h-10 w-16 rounded border border-[#E2E8F0] object-cover bg-[#0F172A]"
                      />
                    </td>
                    <td className="py-2.5 px-3 align-middle">
                      <div className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                        {item.id}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-[#64748B] tabular-nums">
                        {formatTimestamp(item.createdAt)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 align-middle">
                      <div className="max-w-[200px] truncate text-sm font-medium text-[#0F172A]">
                        {item.cameraZone}
                      </div>
                      <div className="mt-0.5 text-xs capitalize text-[#64748B]">
                        {item.sourceType}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 align-middle">
                      <div className="max-w-[200px] truncate text-sm text-[#1E293B]">
                        {item.result.incidentType}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 align-middle whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${sev.textClass}`}
                      >
                        {item.result.severity === "critical" ||
                        item.result.severity === "high" ? (
                          <Siren className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : item.result.accidentDetected ? (
                          <AlertTriangle
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <CheckCircle2
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        )}
                        {sev.shortLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right align-middle font-mono text-xs text-[#334155] tabular-nums">
                      {item.result.confidence}%
                    </td>
                    <td
                      className="py-2.5 px-3 align-middle"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        value={item.status}
                        onChange={(e) =>
                          onUpdateStatus(
                            item.id,
                            e.target.value as IncidentStatus
                          )
                        }
                        aria-label={`Status for ${item.id}`}
                        className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-xs font-medium text-[#0F172A]"
                      >
                        <option value="open">Open</option>
                        <option value="dispatched">Dispatched</option>
                        <option value="resolved">Resolved</option>
                        <option value="false_positive">False Positive</option>
                      </select>
                    </td>
                    <td
                      className="py-2.5 pl-3 pr-4 text-right align-middle"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedId === item.id) setSelectedId(null);
                          onDeleteIncident(item.id);
                        }}
                        className="rounded p-1.5 text-[#64748B] transition-colors hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                        aria-label={`Delete ${item.id}`}
                        title="Delete record"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 text-center text-sm text-[#64748B]"
                  >
                    No logged incidents match your current search or filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Incident Detail Drawer / Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          onClick={() => setSelectedId(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-white px-5 py-3.5">
              <div>
                <div className="font-mono text-xs text-[#64748B] tabular-nums">
                  {selected.id} · {formatTimestamp(selected.createdAt)}
                </div>
                <h3 className="text-base font-semibold text-[#0F172A]">
                  {selected.cameraZone}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                aria-label="Close detail view"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-[1.2fr_1fr]">
              <div className="flex flex-col gap-4">
                <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#0F172A]">
                  <BoundingBoxImage
                    src={selected.thumbnailDataUrl}
                    alt={selected.cameraZone}
                    detections={selected.result.detections}
                    showBoxes={true}
                    hoveredBoxIndex={hoveredBoxIndex}
                    onHoverBox={setHoveredBoxIndex}
                  />
                </div>

                <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
                  <label className="block text-xs font-semibold text-[#0F172A]">
                    Operator Notes
                  </label>
                  <textarea
                    rows={3}
                    value={selected.notes || ""}
                    onChange={(e) => onUpdateNotes(selected.id, e.target.value)}
                    placeholder="Record responder unit numbers, call times, or follow-up actions…"
                    className="mt-2 w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="min-h-[400px]">
                <AnalysisPanel
                  result={selected.result}
                  loading={false}
                  error={null}
                  cameraZone={selected.cameraZone}
                  sourceLabel={selected.sourceLabel}
                  analyzedAt={selected.createdAt}
                  hoveredBoxIndex={hoveredBoxIndex}
                  onHoverBox={setHoveredBoxIndex}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
