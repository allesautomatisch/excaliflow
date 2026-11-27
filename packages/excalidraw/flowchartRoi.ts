import { isFlowchartNodeElement } from "@excalidraw/element/typeChecks";

import type { ExcalidrawElement } from "@excalidraw/element/types";

export type EffortInterval = "run" | "day" | "month";

export type NodeEffort = {
  minutes: number;
  extraCost: number;
  interval: EffortInterval;
};

export const defaultEffort: NodeEffort = {
  minutes: 5,
  extraCost: 0,
  interval: "run",
};

export const defaultRoiSettings = {
  hourlyRate: 60,
  runs: 10,
  workdays: 20,
  investment: 600,
  timeSaving: 75,
};

export type RoiSettings = typeof defaultRoiSettings;

const validNumber = (
  value: unknown,
  min = 0,
  max = Infinity,
): value is number =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= min &&
  value <= max;

export const getNodeEffort = (node: ExcalidrawElement): NodeEffort | null => {
  const effort = node.customData?.roiEffort;
  return effort &&
    validNumber(effort.minutes) &&
    validNumber(effort.extraCost) &&
    ["run", "day", "month"].includes(effort.interval)
    ? effort
    : null;
};

export const getNodeTimeSaving = (node: ExcalidrawElement): number | null => {
  const value = node.customData?.roiTimeSaving;
  return validNumber(value, -Infinity, 100) ? value : null;
};

export const getRoiSettings = (frame: ExcalidrawElement): RoiSettings => {
  const settings = { ...defaultRoiSettings };
  for (const key of Object.keys(settings) as (keyof RoiSettings)[]) {
    const value = frame.customData?.roiSettings?.[key];
    if (
      key === "timeSaving"
        ? validNumber(value, -Infinity, 100)
        : validNumber(value)
    ) {
      settings[key] = value;
    }
  }
  return settings;
};

export const calculateFrameRoi = (
  elements: readonly ExcalidrawElement[],
  settings: RoiSettings,
) => {
  let nodes = 0;
  let exampleNodes = 0;
  let labor = 0;
  let automatedLabor = 0;
  let fees = 0;
  const frequencies = { run: settings.runs, day: settings.workdays, month: 1 };
  for (const element of elements) {
    if (element.isDeleted || !isFlowchartNodeElement(element)) {
      continue;
    }
    const configured = getNodeEffort(element);
    const effort = configured ?? defaultEffort;
    nodes++;
    if (!configured) {
      exampleNodes++;
    }
    const frequency = frequencies[effort.interval];
    const nodeLabor = (effort.minutes / 60) * settings.hourlyRate * frequency;
    const timeSaving = getNodeTimeSaving(element) ?? settings.timeSaving;
    labor += nodeLabor;
    automatedLabor += nodeLabor * (1 - timeSaving / 100);
    fees += effort.extraCost * frequency;
  }
  return {
    nodes,
    exampleNodes,
    currentMonthly: labor + fees,
    futureMonthly: automatedLabor + fees,
  };
};

export const getRoiCards = (
  candidates: readonly ExcalidrawElement[],
  elements: readonly ExcalidrawElement[],
) => {
  const frames = candidates.filter(
    (f) =>
      !f.isDeleted && f.type === "frame" && f.customData?.roiEnabled === true,
  );
  if (!frames.length) {
    return [];
  }
  const children = new Map(
    frames.map((f) => [f.id, [] as ExcalidrawElement[]]),
  );
  for (const element of elements) {
    if (element.frameId) {
      children.get(element.frameId)?.push(element);
    }
  }
  return frames.map((frame) => {
    const settings = getRoiSettings(frame);
    return {
      frame,
      settings,
      totals: calculateFrameRoi(children.get(frame.id)!, settings),
    };
  });
};

export const ROI_CARD_WIDTH = 384;
export const ROI_CARD_GAP = 12;
