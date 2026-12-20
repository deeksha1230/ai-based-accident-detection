import React, { useState } from "react";
import { ImageOff } from "lucide-react";
import { DetectionBox } from "../types";
import { getCategoryColor } from "../utils/media";

interface BoundingBoxImageProps {
  src: string;
  alt: string;
  detections?: DetectionBox[];
  showBoxes?: boolean;
  hoveredBoxIndex?: number | null;
  onHoverBox?: (index: number | null) => void;
  className?: string;
}

export const BoundingBoxImage: React.FC<BoundingBoxImageProps> = ({
  src,
  alt,
  detections = [],
  showBoxes = true,
  hoveredBoxIndex = null,
  onHoverBox,
  className = "",
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex aspect-video w-full flex-col items-center justify-center gap-2 bg-[#F1F5F9] text-[#64748B] ${className}`}
      >
        <ImageOff className="h-6 w-6" aria-hidden="true" />
        <p className="text-sm font-medium text-[#334155]">Frame unavailable</p>
        <p className="text-xs text-[#64748B]">{alt}</p>
      </div>
    );
  }

  return (
    <div
      className={`relative flex w-full items-center justify-center overflow-hidden bg-[#0F172A] ${className}`}
    >
      <div className="relative inline-block max-h-[520px] max-w-full leading-none">
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="block max-h-[520px] max-w-full h-auto w-auto select-none"
        />

        {showBoxes &&
          detections.map((det, idx) => {
            const [ymin, xmin, ymax, xmax] = det.box2d;
            const top = `${ymin / 10}%`;
            const left = `${xmin / 10}%`;
            const height = `${Math.max(1, (ymax - ymin) / 10)}%`;
            const width = `${Math.max(1, (xmax - xmin) / 10)}%`;
            const color = getCategoryColor(det.category);
            const isActive = hoveredBoxIndex === idx;
            const isDimmed = hoveredBoxIndex !== null && !isActive;

            const placeLabelBelow = ymin < 80;

            return (
              <div
                key={`${det.label}-${idx}`}
                onMouseEnter={() => onHoverBox?.(idx)}
                onMouseLeave={() => onHoverBox?.(null)}
                style={{
                  top,
                  left,
                  width,
                  height,
                  borderColor: color,
                  opacity: isDimmed ? 0.35 : 1,
                  boxShadow: isActive ? `0 0 0 2px ${color}40` : undefined,
                }}
                className="pointer-events-auto absolute border-2 transition-opacity duration-150"
              >
                <span
                  style={{ backgroundColor: color }}
                  className={`absolute left-[-2px] max-w-[180px] truncate px-1.5 py-0.5 font-mono text-[11px] font-medium leading-tight text-white whitespace-nowrap ${
                    placeLabelBelow ? "top-full mt-0.5" : "bottom-full mb-0.5"
                  }`}
                >
                  {det.label}
                </span>
              </div>
            );
          })}
      </div>
    </div>
  );
};
