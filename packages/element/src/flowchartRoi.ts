import { isFlowchartNodeElement } from "./typeChecks";

import type { ExcalidrawElement } from "./types";

export const roiIntervals = ["run", "day", "month"] as const;
export type EffortInterval = typeof roiIntervals[number];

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

const numericSettings = {
  hourlyRate: 60,
  runs: 10,
  workdays: 20,
  investment: 0,
  timeSaving: 0,
};

export type RoiSettings = typeof numericSettings & {
  automationRuns: number | null;
  costUnit: "euro" | "hours";
};
export const defaultRoiSettings: RoiSettings = {
  ...numericSettings,
  automationRuns: null,
  costUnit: "euro",
};

export type NodeRevenue = {
  interval: EffortInterval;
  price: number;
  conversion: number;
  automationPrice: number | null;
  automationConversion: number | null;
};
export const defaultRevenue: NodeRevenue = {
  interval: "run",
  price: 0,
  conversion: 100,
  automationPrice: null,
  automationConversion: null,
};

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
    roiIntervals.includes(effort.interval)
    ? effort
    : null;
};

export const getNodeTimeSaving = (node: ExcalidrawElement): number | null => {
  const value = node.customData?.roiTimeSaving;
  return validNumber(value, -Infinity, 100) ? value : null;
};

export const getNodeRevenue = (node: ExcalidrawElement): NodeRevenue | null => {
  const revenue = node.customData?.roiRevenue;
  if (
    !revenue ||
    !validNumber(revenue.price) ||
    !validNumber(revenue.conversion, 0, 100)
  ) {
    return null;
  }
  return {
    interval: roiIntervals.includes(revenue.interval)
      ? revenue.interval
      : "run",
    price: revenue.price,
    conversion: revenue.conversion,
    automationPrice: validNumber(revenue.automationPrice)
      ? revenue.automationPrice
      : null,
    automationConversion: validNumber(revenue.automationConversion, 0, 100)
      ? revenue.automationConversion
      : null,
  };
};

export const getRevenuePerInterval = (
  revenue: NodeRevenue,
  automated = false,
) => {
  const price = automated
    ? revenue.automationPrice ?? revenue.price
    : revenue.price;
  if (revenue.interval !== "run") {
    return price;
  }
  const conversion = automated
    ? revenue.automationConversion ?? revenue.conversion
    : revenue.conversion;
  return price * (conversion / 100);
};

export const getRoiSettings = (frame: ExcalidrawElement): RoiSettings => {
  const settings = { ...defaultRoiSettings };
  const stored = frame.customData?.roiSettings;
  for (const key of Object.keys(
    numericSettings,
  ) as (keyof typeof numericSettings)[]) {
    const value = stored?.[key];
    if (
      key === "timeSaving"
        ? validNumber(value, -Infinity, 100)
        : validNumber(value)
    ) {
      settings[key] = value;
    }
  }
  settings.automationRuns = validNumber(stored?.automationRuns)
    ? stored.automationRuns
    : null;
  if (stored?.costUnit === "hours") {
    settings.costUnit = "hours";
  }
  return settings;
};

export const calculateFrameRoi = (
  elements: readonly ExcalidrawElement[],
  settings: RoiSettings,
) => {
  const automationRuns = settings.automationRuns ?? settings.runs;
  let showAutomation =
    settings.investment !== 0 ||
    settings.timeSaving !== 0 ||
    automationRuns !== settings.runs;
  let nodes = 0;
  let currentMonthly = 0;
  let futureMonthly = 0;
  let currentMonthlyHours = 0;
  let futureMonthlyHours = 0;
  let currentRevenue = 0;
  let futureRevenue = 0;
  let hasRevenue = false;
  const frequencies = { run: settings.runs, day: settings.workdays, month: 1 };
  const automatedFrequencies = { ...frequencies, run: automationRuns };
  for (const element of elements) {
    if (element.isDeleted || !isFlowchartNodeElement(element)) {
      continue;
    }
    nodes++;
    const effort = getNodeEffort(element) ?? defaultEffort;
    const frequency = frequencies[effort.interval];
    const futureFrequency = automatedFrequencies[effort.interval];
    const saving = getNodeTimeSaving(element) ?? settings.timeSaving;
    const hours = effort.minutes / 60;
    const futureHours = hours * (1 - saving / 100);
    showAutomation ||= saving !== 0;
    currentMonthlyHours += frequency * hours;
    futureMonthlyHours += futureFrequency * futureHours;
    currentMonthly +=
      frequency * (hours * settings.hourlyRate + effort.extraCost);
    futureMonthly +=
      futureFrequency * (futureHours * settings.hourlyRate + effort.extraCost);

    const revenue = getNodeRevenue(element);
    if (revenue) {
      hasRevenue = true;
      currentRevenue +=
        getRevenuePerInterval(revenue) * frequencies[revenue.interval];
      futureRevenue +=
        getRevenuePerInterval(revenue, true) *
        automatedFrequencies[revenue.interval];
    }
  }
  return {
    nodes,
    showAutomation: showAutomation || hasRevenue,
    currentMonthly,
    futureMonthly,
    currentMonthlyHours,
    futureMonthlyHours,
    hasRevenue,
    currentRevenue,
    futureRevenue,
  };
};

export const getAnnualResult = (
  totals: ReturnType<typeof calculateFrameRoi>,
  settings: RoiSettings,
) => {
  const current = 12 * (totals.currentRevenue - totals.currentMonthly);
  const recurring = 12 * (totals.futureRevenue - totals.futureMonthly);
  return { current, future: recurring - settings.investment, recurring };
};
