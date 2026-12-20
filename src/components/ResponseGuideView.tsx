import React from "react";
import { Volume2 } from "lucide-react";
import { playAlertChime } from "../utils/media";

const SEVERITY_TIERS = [
  {
    level: "Clear",
    colorClass: "text-[#15803D]",
    criteria:
      "Normal traffic spacing, unobstructed aisles, and no visible impact or dangerous debris.",
    routing: "Log optionally. No dispatch needed.",
  },
  {
    level: "Low",
    colorClass: "text-[#A16207]",
    criteria:
      "Minor roadway debris, stopped vehicle safely on shoulder, or early congestion hazard without collision.",
    routing: "Monitor camera feed and schedule maintenance check if obstruction persists.",
  },
  {
    level: "Moderate",
    colorClass: "text-[#B45309]",
    criteria:
      "Low-speed fender bender, single-vehicle guardrail contact, or tipped warehouse pallet blocking an active aisle.",
    routing: "Notify local traffic control or facility supervisor; dispatch tow or cleanup crew.",
  },
  {
    level: "High",
    colorClass: "text-[#C2410C]",
    criteria:
      "Multi-vehicle collision blocking active travel lanes, pedestrian struck hazard, or substantial debris across traffic.",
    routing: "Immediate Police and EMS alert; activate upstream lane closures and warning signs.",
  },
  {
    level: "Critical",
    colorClass: "text-[#B91C1C]",
    criteria:
      "Rollover, high-energy impact, visible smoke/fire, structural collapse, or immediate life-safety emergency.",
    routing: "Priority Ambulance, Fire & Rescue, and Police dispatch; hold camera feed for responder guidance.",
  },
];

export const ResponseGuideView: React.FC = () => {
  return (
    <div className="max-w-4xl space-y-8">
      <section className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-5 py-4">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Severity Classification Matrix
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            Standard operational criteria used by Watchline to classify frames
            and prioritize operator attention.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 pl-5 pr-4">Severity</th>
                <th className="py-2.5 px-4">Visible Evidence</th>
                <th className="py-2.5 pl-4 pr-5">Recommended Routing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {SEVERITY_TIERS.map((tier) => (
                <tr key={tier.level}>
                  <td
                    className={`py-3.5 pl-5 pr-4 align-top font-semibold whitespace-nowrap ${tier.colorClass}`}
                  >
                    {tier.level}
                  </td>
                  <td className="py-3.5 px-4 align-top text-[#1E293B]">
                    {tier.criteria}
                  </td>
                  <td className="py-3.5 pl-4 pr-5 align-top text-[#475569]">
                    {tier.routing}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Camera Framing Tips
          </h3>
          <ul className="mt-3 space-y-2 text-sm text-[#475569]">
            <li>Position cameras high enough to see lane markings and vehicle spacing clearly.</li>
            <li>For video clips containing moving traffic, use Scan Video Timeline to compare 4 evenly spaced frames.</li>
            <li>Avoid strong windshield glare when testing dashcam captures at dusk or rain.</li>
            <li>Always confirm automated detections visually before dispatching emergency units.</li>
          </ul>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Audio Alert Test
          </h3>
          <p className="mt-2 text-sm text-[#475569]">
            Preview the synthesized chime tones played during live monitoring
            when an accident is detected.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => playAlertChime("moderate")}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
            >
              <Volume2 className="h-3.5 w-3.5 text-[#D97706]" />
              Moderate (1 chime)
            </button>
            <button
              type="button"
              onClick={() => playAlertChime("high")}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
            >
              <Volume2 className="h-3.5 w-3.5 text-[#EA580C]" />
              High (2 chimes)
            </button>
            <button
              type="button"
              onClick={() => playAlertChime("critical")}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
            >
              <Volume2 className="h-3.5 w-3.5 text-[#DC2626]" />
              Critical (3 chimes)
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
