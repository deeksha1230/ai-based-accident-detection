import { SampleScene } from "../types";

export const SAMPLE_SCENES: SampleScene[] = [
  {
    id: "intersection-collision",
    title: "Urban Intersection",
    zone: "8th Ave & Pine St — Cam 04",
    environment: "Municipal CCTV",
    description:
      "Elevated intersection view showing two stopped sedans in the crosswalk with hazard lights and roadway debris.",
    imageUrl: "/src/assets/images/sample_intersection_collision_1797778596588.jpg",
  },
  {
    id: "highway-normal",
    title: "Expressway Mainline",
    zone: "I-90 East Milepost 14 — Cam 11",
    environment: "Highway CCTV",
    description:
      "Clear afternoon multi-lane expressway monitoring feed with steady, well-spaced vehicle flow.",
    imageUrl: "/src/assets/images/sample_highway_normal_1797778595925.jpg",
  },
  {
    id: "rainy-shoulder",
    title: "Wet Roadway Shoulder",
    zone: "Cedar Valley Rd — Dashcam 02",
    environment: "Dashcam",
    description:
      "Rainy dusk roadway with a delivery van positioned against a shoulder guardrail and flashing hazard signals.",
    imageUrl: "/src/assets/images/sample_rainy_shoulder_1797778598208.jpg",
  },
  {
    id: "warehouse-hazard",
    title: "Warehouse Aisle 7",
    zone: "Distribution Bay B — Cam 07",
    environment: "Facility CCTV",
    description:
      "Interior logistics bay angle with a collapsed pallet load obstructing the painted forklift driving aisle.",
    imageUrl: "/src/assets/images/sample_warehouse_hazard_1797778599512.jpg",
  },
];
