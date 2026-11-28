import { isFlowchartNodeElement } from "./typeChecks";

import type { ExcalidrawElement } from "./types";

export type EffortInterval = "run" | "day" | "month";

export type NodeEffort = {
  minutes: number;
  extraCost: number;
  interval: EffortInterval;
};

export const defaultEffort: NodeEffort = {
  minutes: 0,
  extraCost: 0,
  interval: "run",
};

export const defaultRoiSettings = {
  hourlyRate: 60,
  runs: 10,
  workdays: 20,
  investment: 0,
  timeSaving: 0,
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
  let showAutomation = settings.investment !== 0 || settings.timeSaving !== 0;
  let nodes = 0;
  let labor = 0;
  let automatedLabor = 0;
  let fees = 0;
  const frequencies = { run: settings.runs, day: settings.workdays, month: 1 };
  for (const element of elements) {
    if (element.isDeleted || !isFlowchartNodeElement(element)) {
      continue;
    }
    const effort = getNodeEffort(element) ?? defaultEffort;
    nodes++;
    const frequency = frequencies[effort.interval];
    const nodeLabor = (effort.minutes / 60) * settings.hourlyRate * frequency;
    const timeSaving = getNodeTimeSaving(element) ?? settings.timeSaving;
    showAutomation ||= timeSaving !== 0;
    labor += nodeLabor;
    automatedLabor += nodeLabor * (1 - timeSaving / 100);
    fees += effort.extraCost * frequency;
  }
  return {
    nodes,
    showAutomation,
    currentMonthly: labor + fees,
    futureMonthly: automatedLabor + fees,
  };
};
