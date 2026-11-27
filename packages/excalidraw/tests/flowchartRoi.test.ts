import { convertToExcalidrawElements } from "@excalidraw/element";

import { exportToSvg } from "../scene/export";
import { serializeAsJSON } from "../data/json";
import { restoreElements } from "../data/restore";
import {
  calculateFrameRoi,
  defaultRoiSettings,
  getRoiSettings,
} from "../flowchartRoi";

it("sums mixed intervals, using example effort only for unconfigured nodes", () => {
  const elements = convertToExcalidrawElements([
    { type: "rectangle", x: 0, y: 0, label: { text: "Example step" } },
    {
      type: "diamond",
      x: 100,
      y: 0,
      customData: { roiEffort: { minutes: 15, extraCost: 2, interval: "day" } },
    },
    {
      type: "ellipse",
      x: 200,
      y: 0,
      customData: {
        roiEffort: { minutes: 0, extraCost: 5, interval: "month" },
      },
    },
    { type: "arrow", x: 0, y: 100 },
  ]);
  // Labor is 50 + 300 per month. Both scenarios include the same 45 in fees.
  expect(calculateFrameRoi(elements, defaultRoiSettings)).toEqual({
    nodes: 3,
    exampleNodes: 1,
    currentMonthly: 395,
    futureMonthly: 132.5,
  });
});

it("applies each node's saving to labor and inherits negative frame rates for missing or null overrides", () => {
  const nodes = [undefined, null, 0, -50, 100].map((timeSaving) => ({
    type: "rectangle" as const,
    x: 0,
    y: 0,
    customData: {
      roiEffort: { minutes: 60, extraCost: 10, interval: "month" },
      ...(timeSaving === undefined ? {} : { roiTimeSaving: timeSaving }),
    },
  }));
  const elements = convertToExcalidrawElements(nodes);
  const frame = convertToExcalidrawElements([
    {
      type: "frame",
      children: [],
      customData: { roiSettings: { timeSaving: -25 } },
    },
  ])[0];
  const settings = getRoiSettings(frame);
  expect(settings.timeSaving).toBe(-25);
  expect(calculateFrameRoi(elements, settings)).toEqual({
    nodes: 5,
    exampleNodes: 0,
    currentMonthly: 350,
    futureMonthly: 350,
  });
  expect(
    calculateFrameRoi(elements, { ...settings, timeSaving: 50 }).futureMonthly,
  ).toBe(260);
});

it.each([true, false])(
  "restores backend scene data with ROI visibility %s",
  (roiEnabled) => {
    const roiSettings = {
      hourlyRate: 80,
      runs: 8,
      workdays: 17,
      investment: 400,
      timeSaving: -10,
    };
    const roiEffort = { minutes: 15, extraCost: 2, interval: "day" };
    const scene = convertToExcalidrawElements(
      [
        {
          type: "rectangle",
          id: "step",
          x: 10,
          y: 10,
          customData: { roiEffort, roiTimeSaving: 0 },
        },
        {
          type: "frame",
          id: "frame",
          children: ["step"],
          customData: { roiEnabled, roiSettings },
        },
      ],
      { regenerateIds: false },
    );
    const saved = JSON.parse(serializeAsJSON(scene, {}, {}, "database"));
    const restored = restoreElements(saved.elements, null, {
      repairBindings: true,
      deleteInvisibleElements: true,
    });
    expect(restored.find((el) => el.id === "frame")?.customData).toEqual({
      roiEnabled,
      roiSettings,
    });
    expect(restored.find((el) => el.id === "step")).toMatchObject({
      frameId: "frame",
      customData: { roiEffort, roiTimeSaving: 0 },
    });
  },
);

it.each([true, false])(
  "exports the single-frame SVG viewport with ROI enabled = %s",
  async (roiEnabled) => {
    const elements = convertToExcalidrawElements(
      [
        {
          type: "rectangle",
          id: "step",
          x: 150,
          y: 180,
          width: 80,
          height: 24,
        },
        { type: "frame", children: ["step"], customData: { roiEnabled } },
      ],
      { regenerateIds: false },
    );
    const frame = elements.find((el) => el.type === "frame");
    if (!frame || frame.type !== "frame") {
      throw new Error("Missing fixture frame");
    }
    const svg = await exportToSvg(
      elements,
      { exportBackground: false, viewBackgroundColor: "#fff" },
      null,
      { exportingFrame: frame, skipInliningFonts: true },
    );
    const card = svg.querySelector("g[aria-label]");
    expect(Boolean(card)).toBe(roiEnabled);
    if (roiEnabled) {
      expect(card?.querySelectorAll("path[fill='none']")).toHaveLength(2);
      expect(Number(svg.getAttribute("width"))).toBeGreaterThan(frame.width);
      expect(Number(svg.getAttribute("height"))).toBeGreaterThan(frame.height);
    } else {
      expect(Number(svg.getAttribute("width"))).toBe(frame.width);
      expect(Number(svg.getAttribute("height"))).toBe(frame.height);
    }
  },
);
