import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = "gemini-helium";
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const DETECTION_SCHEMA = {
  type: "object",
  properties: {
    accidentDetected: {
      type: "boolean",
      description:
        "True if a collision, crash, rollover, vehicle-off-road incident, pedestrian hazard, fall, tipped load, or dangerous roadway/workplace accident obstruction is visible.",
    },
    severity: {
      type: "string",
      enum: ["none", "low", "moderate", "high", "critical"],
      description:
        "Overall severity assessment. 'none' if safe/normal traffic; 'low' for minor hazard or slight scuff/debris; 'moderate' for fender bender, single-vehicle guardrail bump, or blocked aisle; 'high' for major multi-vehicle crash or blocked lanes with high risk; 'critical' for severe wreck, rollover, fire/smoke, or immediate life-safety emergency.",
    },
    confidence: {
      type: "integer",
      description: "Confidence percentage from 0 to 100 in this assessment.",
    },
    incidentType: {
      type: "string",
      description:
        "Concise human-readable classification such as 'Rear-end collision', 'Guardrail runoff', 'Blocked warehouse aisle', 'Side-impact crash', 'Roadway debris', or 'Normal traffic flow'.",
    },
    summary: {
      type: "string",
      description:
        "Clear, factual 1-2 sentence description of what is visible in the frame, including weather/lighting and lane impact when relevant.",
    },
    hazards: {
      type: "array",
      items: { type: "string" },
      description:
        "Specific safety hazards visible (e.g., 'Crosswalk partially blocked', 'Wet asphalt with reduced traction', 'Loose bumper debris'). Empty array if none.",
    },
    involvedObjects: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          count: { type: "integer" },
          condition: { type: "string" },
        },
        required: ["label", "count", "condition"],
      },
      description:
        "Key vehicles, persons, or objects relevant to the scene or incident.",
    },
    detections: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          category: {
            type: "string",
            enum: ["accident", "vehicle", "person", "hazard"],
          },
          box2d: {
            type: "array",
            items: { type: "integer" },
            description:
              "Normalized bounding box [ymin, xmin, ymax, xmax] scaled strictly 0 to 1000 relative to image height and width.",
          },
        },
        required: ["label", "category", "box2d"],
      },
      description:
        "Up to 10 tight bounding boxes highlighting key vehicles, people near risk areas, debris/hazards, and the accident impact zone itself.",
    },
    recommendedActions: {
      type: "array",
      items: { type: "string" },
      description:
        "Concrete, concise next steps for traffic operators or safety officers.",
    },
    emergencyServices: {
      type: "object",
      properties: {
        police: { type: "boolean" },
        ambulance: { type: "boolean" },
        fireRescue: { type: "boolean" },
        towService: { type: "boolean" },
        highwayPatrol: { type: "boolean" },
      },
      required: [
        "police",
        "ambulance",
        "fireRescue",
        "towService",
        "highwayPatrol",
      ],
    },
    sceneConditions: {
      type: "string",
      description:
        "Brief lighting, weather, and surface note (e.g., 'Overcast daylight, damp pavement').",
    },
  },
  required: [
    "accidentDetected",
    "severity",
    "confidence",
    "incidentType",
    "summary",
    "hazards",
    "involvedObjects",
    "detections",
    "recommendedActions",
    "emergencyServices",
    "sceneConditions",
  ],
};

const VIDEO_SEQUENCE_SCHEMA = {
  ...DETECTION_SCHEMA,
  properties: {
    ...DETECTION_SCHEMA.properties,
    impactFrameIndex: {
      type: "integer",
      description:
        "0-based index of the sampled frame that most clearly shows the incident or peak hazard.",
    },
    timeline: {
      type: "array",
      items: {
        type: "object",
        properties: {
          frameIndex: { type: "integer" },
          stage: {
            type: "string",
            enum: ["normal", "pre-event", "impact", "aftermath"],
          },
          observation: { type: "string" },
        },
        required: ["frameIndex", "stage", "observation"],
      },
      description: "Per-frame chronological progression notes.",
    },
  },
  required: [
    ...DETECTION_SCHEMA.required,
    "impactFrameIndex",
    "timeline",
  ],
};

const SYSTEM_INSTRUCTION =
  "You are Watchline, a disciplined visual safety and accident-detection analyst reviewing traffic CCTV, dashcam, roadway, and industrial workplace camera frames. Be strictly factual and grounded in visible evidence only. Do not exaggerate normal traffic into an accident. If vehicles are spaced normally and moving safely with no collision, runoff, debris, or tipped load, set accidentDetected to false and severity to 'none'. For bounding boxes, return accurate normalized [ymin, xmin, ymax, xmax] integers from 0 to 1000 matching the image dimensions.";

function stripDataUrlPrefix(raw: string): { base64: string; detectedMime?: string } {
  const trimmed = raw.trim();
  const match = /^data:([^;]+);base64,(.+)$/i.exec(trimmed);
  if (match) {
    return { detectedMime: match[1].toLowerCase(), base64: match[2] };
  }
  return { base64: trimmed };
}

function normalizeBox(raw: unknown): [number, number, number, number] | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const nums = raw.map((v) => Math.round(Number(v)));
  if (nums.some((n) => !Number.isFinite(n))) return null;
  const ymin = Math.max(0, Math.min(990, nums[0]));
  const xmin = Math.max(0, Math.min(990, nums[1]));
  const ymax = Math.max(ymin + 10, Math.min(1000, nums[2]));
  const xmax = Math.max(xmin + 10, Math.min(1000, nums[3]));
  return [ymin, xmin, ymax, xmax];
}

function sanitizeDetectionPayload(data: Record<string, unknown>) {
  const rawDetections = Array.isArray(data.detections) ? data.detections : [];
  const detections = rawDetections
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const obj = item as Record<string, unknown>;
      const box2d = normalizeBox(obj.box2d);
      if (!box2d) return null;
      const category =
        obj.category === "accident" ||
        obj.category === "vehicle" ||
        obj.category === "person" ||
        obj.category === "hazard"
          ? obj.category
          : "hazard";
      return {
        label: String(obj.label || category).slice(0, 60),
        category,
        box2d,
      };
    })
    .filter((d): d is NonNullable<typeof d> => d !== null)
    .slice(0, 12);

  const confidenceNum = Number(data.confidence);
  const confidence = Number.isFinite(confidenceNum)
    ? Math.max(0, Math.min(100, Math.round(confidenceNum)))
    : 0;

  return {
    ...data,
    confidence,
    detections,
  };
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage =
    err instanceof Error ? err.message : "Failed to analyze media with Gemini.";
  const lower = rawMessage.toLowerCase();

  if (lower.includes("api_key_invalid") || lower.includes("api key")) {
    return {
      status: 400,
      message:
        "Invalid or missing API key. Check your key in Settings > Secrets.",
    };
  }
  if (lower.includes("permission_denied") || lower.includes("403")) {
    return {
      status: 403,
      message:
        "Permission denied by the Gemini API. Verify your API key in Settings > Secrets.",
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429")) {
    return {
      status: 429,
      message:
        "Gemini API rate limit or quota reached. Wait a moment and retry, or check your billing tier in Settings > Secrets.",
    };
  }
  if (lower.includes("not_found") || lower.includes("404")) {
    return {
      status: 404,
      message: `Model '${MODEL_NAME}' was not found on the configured Gemini API endpoint.`,
    };
  }
  return {
    status: 502,
    message: rawMessage.slice(0, 260),
  };
}

async function runWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  let lastError: unknown;
  while (attempt <= maxRetries) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : "";
      const retryable =
        msg.includes("503") ||
        msg.includes("500") ||
        msg.includes("timeout") ||
        msg.includes("temporarily unavailable");
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
      attempt += 1;
    }
  }
  throw lastError;
}

const app = express();
app.use(express.json({ limit: "25mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, model: MODEL_NAME });
});

app.post("/api/analyze-frame", async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error:
        "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
    });
    return;
  }

  try {
    const body = req.body ?? {};
    const rawImage = typeof body.imageBase64 === "string" ? body.imageBase64 : "";
    if (!rawImage) {
      res.status(400).json({ error: "Missing imageBase64 payload." });
      return;
    }

    const { base64, detectedMime } = stripDataUrlPrefix(rawImage);
    const requestedMime =
      typeof body.mimeType === "string" ? body.mimeType.toLowerCase() : "";
    const mimeType = ALLOWED_MIME_TYPES.has(requestedMime)
      ? requestedMime
      : detectedMime && ALLOWED_MIME_TYPES.has(detectedMime)
        ? detectedMime
        : "image/jpeg";

    if (base64.length > 18_000_000) {
      res.status(413).json({ error: "Image payload is too large (max ~13 MB)." });
      return;
    }

    const cameraZone =
      typeof body.cameraZone === "string" && body.cameraZone.trim()
        ? body.cameraZone.trim().slice(0, 100)
        : "Unspecified Camera Zone";
    const sourceLabel =
      typeof body.sourceLabel === "string" && body.sourceLabel.trim()
        ? body.sourceLabel.trim().slice(0, 120)
        : "Uploaded Frame";

    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: "low" },
        store: false,
        input: [
          {
            type: "image",
            mime_type: mimeType,
            data: base64,
          },
          {
            type: "text",
            text: `Inspect this single camera frame from "${cameraZone}" (${sourceLabel}). Determine whether any traffic collision, vehicle runoff, pedestrian danger, workplace accident, or safety hazard obstruction is present. Return exact bounding boxes in normalized [ymin, xmin, ymax, xmax] 0-1000 coordinates.`,
          },
        ],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: DETECTION_SCHEMA,
        },
      })
    );

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({
        error: "Gemini returned an empty analysis response. Please retry.",
      });
      return;
    }

    const parsed = JSON.parse(text) as Record<string, unknown>;
    res.json({
      result: sanitizeDetectionPayload(parsed),
      analyzedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/analyze-video-sequence", async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error:
        "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
    });
    return;
  }

  try {
    const body = req.body ?? {};
    const frames = Array.isArray(body.frames) ? body.frames.slice(0, 4) : [];
    if (frames.length === 0) {
      res.status(400).json({ error: "Provide at least 1 extracted video frame." });
      return;
    }

    const cameraZone =
      typeof body.cameraZone === "string" && body.cameraZone.trim()
        ? body.cameraZone.trim().slice(0, 100)
        : "Uploaded Video Feed";
    const sourceLabel =
      typeof body.sourceLabel === "string" && body.sourceLabel.trim()
        ? body.sourceLabel.trim().slice(0, 120)
        : "Video Clip";

    const inputBlocks: Array<
      | { type: "text"; text: string }
      | { type: "image"; mime_type: string; data: string }
    > = [
      {
        type: "text",
        text: `Analyze this chronological sequence of ${frames.length} video keyframes from "${cameraZone}" (${sourceLabel}). Track vehicle/object progression across frames, identify the impact or peak-hazard frame index (0-based), describe each frame in timeline[], and return bounding boxes [ymin, xmin, ymax, xmax] scaled 0-1000 matching the impact frame.`,
      },
    ];

    for (let i = 0; i < frames.length; i += 1) {
      const f = frames[i] as Record<string, unknown>;
      const raw = typeof f.imageBase64 === "string" ? f.imageBase64 : "";
      if (!raw) continue;
      const { base64, detectedMime } = stripDataUrlPrefix(raw);
      const mimeType =
        typeof f.mimeType === "string" && ALLOWED_MIME_TYPES.has(f.mimeType)
          ? f.mimeType
          : detectedMime && ALLOWED_MIME_TYPES.has(detectedMime)
            ? detectedMime
            : "image/jpeg";
      const offsetSec = Number(f.timeOffsetSec);
      const labelTime = Number.isFinite(offsetSec)
        ? `${offsetSec.toFixed(1)}s`
        : `Frame ${i + 1}`;
      inputBlocks.push({
        type: "text",
        text: `Frame index ${i} (timestamp ${labelTime}):`,
      });
      inputBlocks.push({
        type: "image",
        mime_type: mimeType,
        data: base64,
      });
    }

    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: "low" },
        store: false,
        input: inputBlocks,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: VIDEO_SEQUENCE_SCHEMA,
        },
      })
    );

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({
        error: "Gemini returned an empty sequence analysis. Please retry.",
      });
      return;
    }

    const parsed = JSON.parse(text) as Record<string, unknown>;
    const impactIdxRaw = Number(parsed.impactFrameIndex);
    const impactFrameIndex = Number.isFinite(impactIdxRaw)
      ? Math.max(0, Math.min(frames.length - 1, Math.round(impactIdxRaw)))
      : 0;

    res.json({
      result: {
        ...sanitizeDetectionPayload(parsed),
        impactFrameIndex,
      },
      analyzedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/generate-brief", async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error:
        "GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.",
    });
    return;
  }

  try {
    const body = req.body ?? {};
    const tone =
      body.tone === "insurance" || body.tone === "safety" || body.tone === "dispatch"
        ? body.tone
        : "dispatch";
    const incident = body.incident ?? {};

    const audienceMap: Record<string, string> = {
      dispatch:
        "Write a crisp, urgent radio/CAD emergency dispatch brief under 110 words with plain lines (no markdown headers, no asterisks): Unit priority, Location, Event, Hazards, Requested Services, Immediate Action.",
      safety:
        "Write a clear workplace/traffic safety officer memo under 130 words in plain text (no markdown headers, no asterisks) documenting observed facts, root hazard, and corrective steps.",
      insurance:
        "Write a neutral, factual incident log summary under 130 words in plain text (no markdown headers, no asterisks) suitable for claim intake documentation, stating only visible facts without assigning legal fault.",
    };

    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction:
          "You draft concise, factual operational briefs from structured accident detection data. Output plain text only without markdown decoration.",
        generation_config: { thinking_level: "minimal" },
        store: false,
        input: `${audienceMap[tone]}\n\nIncident data:\n${JSON.stringify(incident, null, 2)}`,
      })
    );

    const brief = interaction.output_text?.trim();
    if (!brief) {
      res.status(502).json({ error: "Could not generate brief." });
      return;
    }

    res.json({ brief });
  } catch (err) {
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  const distDir = path.resolve(__dirname, "dist");

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Watchline server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
