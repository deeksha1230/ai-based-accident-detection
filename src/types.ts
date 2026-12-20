export type SeverityLevel = "none" | "low" | "moderate" | "high" | "critical";

export type DetectionCategory = "accident" | "vehicle" | "person" | "hazard";

export type IncidentStatus = "open" | "dispatched" | "resolved" | "false_positive";

export type SourceMode = "upload" | "camera" | "samples";

export type NavView = "detect" | "incidents" | "guide";

export type BriefTone = "dispatch" | "safety" | "insurance";

export interface DetectionBox {
  label: string;
  category: DetectionCategory;
  box2d: [number, number, number, number]; // [ymin, xmin, ymax, xmax] 0..1000
}

export interface InvolvedObject {
  label: string;
  count: number;
  condition: string;
}

export interface EmergencyServices {
  police: boolean;
  ambulance: boolean;
  fireRescue: boolean;
  towService: boolean;
  highwayPatrol: boolean;
}

export interface VideoTimelineItem {
  frameIndex: number;
  stage: "normal" | "pre-event" | "impact" | "aftermath";
  observation: string;
}

export interface DetectionResult {
  accidentDetected: boolean;
  severity: SeverityLevel;
  confidence: number;
  incidentType: string;
  summary: string;
  hazards: string[];
  involvedObjects: InvolvedObject[];
  detections: DetectionBox[];
  recommendedActions: string[];
  emergencyServices: EmergencyServices;
  sceneConditions: string;
  impactFrameIndex?: number;
  timeline?: VideoTimelineItem[];
}

export interface SampleScene {
  id: string;
  title: string;
  zone: string;
  environment: string;
  description: string;
  imageUrl: string;
}

export interface ExtractedFrame {
  id: string;
  dataUrl: string;
  mimeType: string;
  timeOffsetSec: number;
}

export interface IncidentRecord {
  id: string;
  createdAt: string;
  cameraZone: string;
  sourceLabel: string;
  sourceType: "image" | "video" | "camera" | "sample";
  thumbnailDataUrl: string;
  status: IncidentStatus;
  result: DetectionResult;
  notes?: string;
}
