import { convertToExcalidrawElements } from "@excalidraw/element";

import { roiChartData } from "../roiChartData";
import { exportToSvg } from "../scene/export";
import { getRoiCardPosition, snapRoiCard } from "../roiCardPlacement";
import { serializeAsJSON } from "../data/json";
import { restoreElements } from "../data/restore";
import {
  calculateFrameRoi,
  defaultRoiSettings,
  getRoiSettings,
  getAnnualResult,
} from "../flowchartRoi";

it("switches the automation legend between recurring annual cost and the hovered month's cumulative difference", () => {
  const totals = {
    hasRevenue: false,
    currentRevenue: 0,
    futureRevenue: 0,
    nodes: 8,
    showAutomation: true,
    currentMonthly: 5950,
    futureMonthly: 2860,
    currentMonthlyHours: 0,
    futureMonthlyHours: 0,
  };
  const euro = new Intl.NumberFormat("en", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });
  const automation = (investment: number, month: number | null) =>
    roiChartData(totals, { ...defaultRoiSettings, investment }, euro, month)
      .series[1];

  expect(automation(0, null)).toMatchObject({
    legendAmount: "€34,320",
    legendSuffix: "",
  });
  expect(automation(0.01, null).legendSuffix).toBe("");
  expect(automation(5000, null)).toMatchObject({
    legendAmount: "€39,320",
    legendSuffix: "(€34,320 per year)",
  });
  expect(automation(0, 7)).toMatchObject({
    legendAmount: "€20,020",
    legendSuffix: "(€21,630 saved)",
  });
  expect(automation(5000, 7).legendSuffix).toBe("(€16,630 saved)");
  expect(automation(5000, 0).legendSuffix).toBe("(€5,000 extra)");
  expect(automation(0, 0).legendSuffix).toBe("(€0 saved)");
  expect(automation(0, 12).legendSuffix).toBe("(€37,080 saved)");
});

it("counts unconfigured nodes with zero effort and sums the configured intervals", () => {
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
  // Configured labor is 300 per month. Both scenarios include the same 45 in fees.
  expect(calculateFrameRoi(elements, defaultRoiSettings)).toEqual({
    hasRevenue: false,
    currentRevenue: 0,
    futureRevenue: 0,
    nodes: 3,
    showAutomation: false,
    currentMonthly: 345,
    futureMonthly: 345,
    currentMonthlyHours: 5,
    futureMonthlyHours: 5,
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
  expect(settings.costUnit).toBe("euro");
  expect(calculateFrameRoi(elements, settings)).toEqual({
    hasRevenue: false,
    currentRevenue: 0,
    futureRevenue: 0,
    nodes: 5,
    showAutomation: true,
    currentMonthly: 350,
    futureMonthly: 350,
    currentMonthlyHours: 5,
    futureMonthlyHours: 5,
  });
  expect(
    calculateFrameRoi(elements, { ...settings, timeSaving: 50 }).futureMonthly,
  ).toBe(260);
});

it.each([true, false])(
  "restores backend scene data with ROI visibility %s",
  (roiEnabled) => {
    const roiPlacement = { x: "before", y: 123.5 };
    const roiSettings = {
      hourlyRate: 80,
      runs: 8,
      automationRuns: 15,
      workdays: 17,
      investment: 400,
      timeSaving: -10,
      costUnit: "hours",
    };
    const roiEffort = { minutes: 15, extraCost: 2, interval: "day" };
    const roiRevenue = {
      interval: "month",
      price: 100,
      conversion: 10,
      automationPrice: null,
      automationConversion: 15,
    };
    const scene = convertToExcalidrawElements(
      [
        {
          type: "rectangle",
          id: "step",
          x: 10,
          y: 10,
          customData: { roiEffort, roiRevenue, roiTimeSaving: 0 },
        },
        {
          type: "frame",
          id: "frame",
          children: ["step"],
          customData: { roiEnabled, roiSettings, roiPlacement },
        },
      ],
      { regenerateIds: false },
    );
    const saved = JSON.parse(serializeAsJSON(scene, {}, {}, "database"));
    const restored = restoreElements(saved.elements, null, {
      repairBindings: true,
      deleteInvisibleElements: true,
    });
    const restoredFrame = restored.find((el) => el.id === "frame")!;
    expect(restoredFrame.customData).toEqual({
      roiEnabled,
      roiSettings,
      roiPlacement,
    });
    expect(getRoiSettings(restoredFrame).costUnit).toBe("hours");
    expect(restored.find((el) => el.id === "step")).toMatchObject({
      frameId: "frame",
      customData: { roiEffort, roiRevenue, roiTimeSaving: 0 },
    });
  },
);

it.each([
  { roiEnabled: false, roiSettings: undefined, lines: 0 },
  { roiEnabled: true, roiSettings: undefined, lines: 1 },
  { roiEnabled: true, roiSettings: undefined, saving: 80, lines: 2 },
  { roiEnabled: true, roiSettings: undefined, saving: -25, lines: 2 },
  { roiEnabled: true, roiSettings: undefined, saving: 0, lines: 1 },
  { roiEnabled: true, roiSettings: { investment: 0, timeSaving: 0 }, lines: 1 },
  { roiEnabled: true, roiSettings: { investment: 300 }, lines: 2 },
  { roiEnabled: true, roiSettings: { timeSaving: -25 }, lines: 2 },
  { roiEnabled: true, roiSettings: { timeSaving: 75 }, lines: 2 },
])(
  "exports $lines SVG cost lines with ROI enabled = $roiEnabled and settings $roiSettings",
  async ({ roiEnabled, roiSettings, saving, lines }) => {
    const elements = convertToExcalidrawElements(
      [
        {
          type: "rectangle",
          id: "step",
          x: 150,
          y: 180,
          width: 80,
          height: 24,
          customData: {
            roiTimeSaving: saving,
            roiEffort: { minutes: 30, extraCost: 0, interval: "run" },
          },
        },
        {
          type: "frame",
          children: ["step"],
          customData: { roiEnabled, roiSettings },
        },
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
      expect(card?.querySelectorAll("path[fill='none']")).toHaveLength(lines);
      expect(Number(svg.getAttribute("width"))).toBeGreaterThan(frame.width);
      expect(Number(svg.getAttribute("height"))).toBeGreaterThan(frame.height);
    } else {
      expect(Number(svg.getAttribute("width"))).toBe(frame.width);
      expect(Number(svg.getAttribute("height"))).toBe(frame.height);
    }
  },
);

it("docks on all four sides, aligns matching edges, and releases away from the frame at the current zoom", () => {
  const [base] = convertToExcalidrawElements([{ type: "frame", children: [] }]);
  const frame = { ...base, x: 50, y: 70, width: 500, height: 300 };
  const height = 200;
  expect(getRoiCardPosition(frame, height)).toEqual({ x: 562, y: 70 });
  expect(snapRoiCard(frame, -390, 5, height, 1)).toEqual({
    x: "before",
    y: "start",
  });
  expect(snapRoiCard(frame, 507, 104, height, 1)).toEqual({
    x: "after",
    y: "end",
  });
  expect(snapRoiCard(frame, 112, -210, height, 1)).toEqual({
    x: "end",
    y: "before",
  });
  expect(snapRoiCard(frame, 3, 314, height, 1)).toEqual({
    x: "start",
    y: "after",
  });
  expect(snapRoiCard(frame, 3, 500, height, 1)).toEqual({ x: 3, y: 500 });
  expect(snapRoiCard(frame, 520, 43, height, 2)).toEqual({ x: 520, y: 43 });
  expect(getRoiCardPosition(frame, height, { x: "before", y: "end" })).toEqual({
    x: -346,
    y: 170,
  });
  expect(
    getRoiCardPosition({ ...frame, x: 350, y: 190 }, height, { x: 3, y: 500 }),
  ).toEqual({ x: 353, y: 690 });
});

it("includes a freely positioned ROI card above and left of a frame in its SVG viewport", async () => {
  const elements = convertToExcalidrawElements(
    [
      { type: "rectangle", id: "step", x: 100, y: 120, width: 80, height: 40 },
      {
        type: "frame",
        children: ["step"],
        customData: {
          roiEnabled: true,
          roiPlacement: { x: -520, y: -350 },
        },
      },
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
  expect(svg.querySelector("g[aria-label]")?.getAttribute("transform")).toBe(
    "translate(0 0)",
  );
  expect(svg.getAttribute("viewBox")).toBe(
    `0 0 ${520 + frame.width} ${350 + frame.height}`,
  );
});

it("exports frame effort grouped by interval and counts each contributing step once, even with the ROI chart hidden", async () => {
  const step = (
    id: string,
    interval: "month" | "run" | "day",
    minutes: number,
    extraCost: number,
  ) => ({
    id,
    type: "rectangle" as const,
    x: 40,
    y: 40,
    customData: { roiEffort: { minutes, extraCost, interval } },
  });
  const elements = convertToExcalidrawElements(
    [
      step("fee", "month", 0, 200),
      step("first", "run", 30, 0),
      step("second", "run", 10, 5),
      step("zero", "day", 0, 0),
      step("other", "day", 70, 0),
      {
        id: "unset",
        type: "ellipse",
        x: 5,
        y: 5,
        customData: { roiTimeSaving: 100 },
      },
      { type: "frame", children: ["fee", "first", "second", "zero", "unset"] },
      { type: "frame", children: ["other"] },
      { type: "frame", children: [] },
    ],
    { regenerateIds: false },
  );
  const svg = await exportToSvg(
    elements,
    { exportBackground: false, viewBackgroundColor: "#fff" },
    null,
    { skipInliningFonts: true },
  );
  const captions = Array.from(
    svg.querySelectorAll("text"),
    (el) => el.textContent,
  ).filter((text) => text?.includes("with effort"));
  expect(captions).toEqual([
    "3 steps with effort, 40 mins. and €5 / run, €200 / month",
    "1 step with effort, 1:10 hrs. / day",
  ]);
});

it("scales revenue, per-run labor and fees by scenario volume, and keeps day/month costs at their own frequencies", async () => {
  const scene = convertToExcalidrawElements(
    [
      {
        id: "sales",
        type: "rectangle",
        x: 0,
        y: 0,
        customData: {
          roiRevenue: {
            price: 200,
            conversion: 10,
            automationPrice: null,
            automationConversion: 15,
          },
          roiEffort: { minutes: 6, extraCost: 2, interval: "run" },
          roiTimeSaving: 50,
        },
      },
      {
        id: "daily",
        type: "rectangle",
        x: 80,
        y: 0,
        customData: {
          roiEffort: { minutes: 0, extraCost: 1, interval: "day" },
        },
      },
      {
        id: "fixed",
        type: "rectangle",
        x: 160,
        y: 0,
        customData: {
          roiEffort: { minutes: 0, extraCost: 40, interval: "month" },
        },
      },
      {
        type: "frame",
        children: ["sales", "daily", "fixed"],
        customData: {
          roiEnabled: true,
          roiSettings: {
            runs: 100,
            automationRuns: 120,
            investment: 500,
            costUnit: "hours",
          },
        },
      },
    ],
    { regenerateIds: false },
  );
  const frame = scene.find((e) => e.type === "frame")!;
  const settings = getRoiSettings(frame);
  const totals = calculateFrameRoi(scene, settings);
  expect(totals).toMatchObject({
    currentMonthly: 860,
    futureMonthly: 660,
    currentMonthlyHours: 10,
    futureMonthlyHours: 6,
    currentRevenue: 2000,
    futureRevenue: 3600,
    hasRevenue: true,
  });
  expect(getAnnualResult(totals, settings)).toEqual({
    current: 13680,
    future: 34780,
    recurring: 35280,
  });
  expect(
    calculateFrameRoi(scene, { ...settings, automationRuns: null }),
  ).toMatchObject({ futureRevenue: 3000, futureMonthly: 560 });
  expect(
    calculateFrameRoi(scene, { ...settings, automationRuns: 0 }),
  ).toMatchObject({ futureRevenue: 0, futureMonthly: 60 });
  const svg = await exportToSvg(
    scene,
    { exportBackground: false, viewBackgroundColor: "#fff" },
    null,
    { exportingFrame: frame, skipInliningFonts: true },
  );
  const card = svg.querySelector("g[aria-label]")!;
  expect(card.querySelectorAll("path[fill='none']")).toHaveLength(4);
  expect(card.textContent).toContain("Work time over 12 months");
  expect(card.textContent).toContain("With automation 72 hr");
  expect(card.textContent).toContain("Revenue over 12 months");
  expect(card.textContent).toContain("With automation €43,200");
  expect(card.textContent).toContain("With automation €34,780");
  expect(Number(svg.getAttribute("height"))).toBeGreaterThanOrEqual(
    Number(card.querySelector("rect")!.getAttribute("height")),
  );
});

it("keeps monthly revenue fixed and previews current revenue grouped by interval", async () => {
  const scene = convertToExcalidrawElements(
    [
      {
        id: "monthly",
        type: "rectangle",
        x: 0,
        y: 0,
        customData: {
          roiRevenue: {
            interval: "month",
            price: 3000,
            conversion: 10,
            automationPrice: 4000,
            automationConversion: 0,
          },
        },
      },
      {
        id: "legacy",
        type: "rectangle",
        x: 120,
        y: 0,
        customData: {
          roiRevenue: { price: 1000, conversion: 20 },
          roiEffort: { interval: "run", minutes: 5, extraCost: 0 },
        },
      },
      {
        id: "repeat",
        type: "rectangle",
        x: 240,
        y: 0,
        customData: {
          roiRevenue: { interval: "month", price: 500, conversion: 100 },
        },
      },
      {
        id: "daily",
        type: "rectangle",
        x: 360,
        y: 0,
        customData: {
          roiRevenue: {
            interval: "day",
            price: 50,
            conversion: 10,
            automationPrice: 100,
            automationConversion: 0,
          },
        },
      },
      { type: "frame", children: ["monthly", "legacy", "repeat", "daily"] },
    ],
    { regenerateIds: false },
  );
  const settings = {
    ...defaultRoiSettings,
    runs: 10,
    automationRuns: 20,
    workdays: 12,
  };
  expect(calculateFrameRoi(scene, settings)).toMatchObject({
    currentRevenue: 6100,
    futureRevenue: 9700,
  });
  expect(
    calculateFrameRoi(scene, { ...settings, runs: 0, automationRuns: 0 }),
  ).toMatchObject({ currentRevenue: 4100, futureRevenue: 5700 });
  const svg = await exportToSvg(
    scene,
    { exportBackground: false, viewBackgroundColor: "#fff" },
    null,
    { skipInliningFonts: true },
  );
  const labels = Array.from(
    svg.querySelectorAll("text"),
    (el) => el.textContent,
  );
  expect(labels).toEqual(
    expect.arrayContaining([
      "€3,000 / month",
      "5 mins. / run €200 / run",
      "€500 / month",
      "€50 / day",
      "1 step with effort, 5 mins. / run, €200 / run, €50 / day, €3,500 / month",
    ]),
  );
});
