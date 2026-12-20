/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  ClipboardList,
  Menu,
  ScanEye,
  X,
} from "lucide-react";
import { DetectionWorkspace } from "./components/DetectionWorkspace";
import { IncidentLogView } from "./components/IncidentLogView";
import { ResponseGuideView } from "./components/ResponseGuideView";
import { IncidentRecord, IncidentStatus, NavView } from "./types";
import { exportIncidentsCsv } from "./utils/media";

const STORAGE_KEY_INCIDENTS = "watchline_incidents_v1";
const STORAGE_KEY_SCANS = "watchline_scan_count_v1";
const STORAGE_KEY_SOUND = "watchline_sound_enabled_v1";

function loadIncidents(): IncidentRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_INCIDENTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadScanCount(): number {
  try {
    const val = Number(window.localStorage.getItem(STORAGE_KEY_SCANS));
    return Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

function loadSoundEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_SOUND);
    if (raw === null) return true;
    return raw === "true";
  } catch {
    return true;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<NavView>("detect");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [incidents, setIncidents] = useState<IncidentRecord[]>(() =>
    loadIncidents()
  );
  const [totalScans, setTotalScans] = useState<number>(() => loadScanCount());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    loadSoundEnabled()
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY_INCIDENTS,
        JSON.stringify(incidents.slice(0, 50))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [incidents]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_SCANS, String(totalScans));
    } catch {
      // Ignore storage errors
    }
  }, [totalScans]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_SOUND, String(soundEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [soundEnabled]);

  const handleRecordScan = useCallback((record: IncidentRecord) => {
    setIncidents((prev) => [record, ...prev].slice(0, 50));
  }, []);

  const handleScanCompleted = useCallback(() => {
    setTotalScans((prev) => prev + 1);
  }, []);

  const handleUpdateStatus = useCallback(
    (id: string, status: IncidentStatus) => {
      setIncidents((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status } : item))
      );
    },
    []
  );

  const handleUpdateNotes = useCallback((id: string, notes: string) => {
    setIncidents((prev) =>
      prev.map((item) => (item.id === id ? { ...item, notes } : item))
    );
  }, []);

  const handleDeleteIncident = useCallback((id: string) => {
    setIncidents((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const openAlertsCount = incidents.filter(
    (item) => item.result.accidentDetected && item.status === "open"
  ).length;

  const navItems: Array<{
    id: NavView;
    label: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: "detect", label: "Live Detection", icon: ScanEye },
    { id: "incidents", label: "Incident Log", icon: ClipboardList },
    { id: "guide", label: "Response Guide", icon: BookOpen },
  ];

  const pageTitleMap: Record<NavView, string> = {
    detect: "Live Detection",
    incidents: "Incident Log",
    guide: "Response Guide",
  };

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-[#E2E8F0] bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-15 items-center justify-between border-b border-[#E2E8F0] px-5">
          <button
            type="button"
            onClick={() => {
              setActiveView("detect");
              setMobileNavOpen(false);
            }}
            className="text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            Watchline
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary">
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveView(id);
                  setMobileNavOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? "bg-[#0F172A] text-white"
                    : "text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  {label}
                </span>
                {id === "incidents" && openAlertsCount > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      active ? "text-white/90" : "text-[#DC2626] font-semibold"
                    }`}
                  >
                    {openAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quiet Session Summary */}
        <div className="border-t border-[#E2E8F0] p-4">
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between text-[#475569]">
              <span>Frames scanned</span>
              <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                {totalScans}
              </span>
            </div>
            <div className="flex items-center justify-between text-[#475569]">
              <span>Logged records</span>
              <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                {incidents.length}
              </span>
            </div>
            <div className="flex items-center justify-between text-[#475569]">
              <span>Open alerts</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  openAlertsCount > 0 ? "text-[#DC2626]" : "text-[#0F172A]"
                }`}
              >
                {openAlertsCount}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-15 items-center justify-between gap-4 border-b border-[#E2E8F0] bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded p-1.5 text-[#475569] hover:bg-[#F1F5F9] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-[#64748B] sm:inline whitespace-nowrap">
                Watchline
              </span>
              <span className="hidden text-[#CBD5E1] sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-semibold text-[#0F172A] whitespace-nowrap">
                {pageTitleMap[activeView]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeView === "incidents" && incidents.length > 0 ? (
              <button
                type="button"
                onClick={() => exportIncidentsCsv(incidents)}
                className="rounded-md bg-[#0F172A] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E293B] whitespace-nowrap shrink-0"
              >
                Export CSV
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveView(activeView === "detect" ? "incidents" : "detect")}
                className="rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
              >
                {activeView === "detect" ? "View Log" : "Open Scanner"}
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 p-4 sm:p-6 lg:p-8">
          {activeView === "detect" && (
            <DetectionWorkspace
              onRecordScan={handleRecordScan}
              onScanCompleted={handleScanCompleted}
              soundEnabled={soundEnabled}
              onToggleSound={() => setSoundEnabled((v) => !v)}
              onOpenIncidentLog={() => setActiveView("incidents")}
            />
          )}

          {activeView === "incidents" && (
            <IncidentLogView
              incidents={incidents}
              onUpdateStatus={handleUpdateStatus}
              onUpdateNotes={handleUpdateNotes}
              onDeleteIncident={handleDeleteIncident}
              onGoToDetect={() => setActiveView("detect")}
            />
          )}

          {activeView === "guide" && <ResponseGuideView />}
        </main>
      </div>
    </div>
  );
}
