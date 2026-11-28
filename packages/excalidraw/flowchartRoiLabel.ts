import { getLineWidth } from "@excalidraw/element/textMeasurements";
import { isFlowchartNodeElement } from "@excalidraw/element/typeChecks";
import { getCapsuleRenderableHeight } from "@excalidraw/element/utils";

import type {
  ExcalidrawElement,
  ExcalidrawFlowchartNodeElement,
  ExcalidrawFrameElement,
  FontString,
} from "@excalidraw/element/types";

import {
  roiIntervals,
  getNodeEffort,
  getNodeRevenue,
  getRevenuePerInterval,
  getNodeTimeSaving,
} from "./flowchartRoi";
import { getLanguage, t } from "./i18n";

import type { EffortInterval, NodeEffort } from "./flowchartRoi";
import type { EffortLabel } from "./scene/types";

const baseSize = 12;
const effortFontFamily = "sans-serif";

const cache = new WeakMap<
  ExcalidrawFlowchartNodeElement,
  {
    version: number;
    language: string;
    label: EffortLabel;
  }
>();

const formatMoney = (value: number, locale: string) =>
  new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 12,
  }).format(value);

const formatRevenue = (
  amount: number,
  interval: EffortInterval,
  locale: string,
) => `+ ${formatMoney(amount, locale)} / ${t(`roi.caption.${interval}`)}`;

const formatEffort = (effort: NodeEffort, locale: string) => {
  const values = [];
  if (effort.minutes || !effort.extraCost) {
    if (effort.minutes > 60) {
      const minutes = Math.round(effort.minutes);
      const hours = Math.floor(minutes / 60);
      const remainder = String(minutes % 60).padStart(2, "0");
      values.push(`${hours}:${remainder} ${t("roi.caption.hours")}`);
    } else {
      const minutes = new Intl.NumberFormat(locale, {
        maximumFractionDigits: 12,
      }).format(effort.minutes);
      values.push(`${minutes} ${t("roi.caption.minutes")}`);
    }
  }
  if (effort.extraCost) {
    values.push(formatMoney(effort.extraCost, locale));
  }
  const interval = t(`roi.caption.${effort.interval}`);
  return `${values.join(` ${t("roi.and")} `)} / ${interval}`;
};

const layoutLabel = (
  text: string,
  width: number,
  height: number,
  insetX = 0,
  insetY = 0,
): EffortLabel => {
  const padding = Math.min(6, width / 12, height / 12);
  const x = insetX + padding;
  const textWidth = getLineWidth(
    text,
    `${baseSize}px ${effortFontFamily}` as FontString,
  );
  const fontSize = Math.min(
    baseSize,
    height / 6,
    ((width - 2 * x) * baseSize) / Math.max(1, textWidth),
  );
  return {
    text,
    fontSize,
    fontFamily: effortFontFamily,
    x,
    y: height - insetY - padding,
  };
};

export const getNodeEffortLabel = (node: ExcalidrawFlowchartNodeElement) => {
  if (!node.customData || node.concealed) {
    return null;
  }
  const language = getLanguage().code;
  const cached = cache.get(node);
  if (cached?.version === node.version && cached.language === language) {
    return cached.label;
  }
  const effort = getNodeEffort(node);
  const timeSaving = getNodeTimeSaving(node);
  const revenue = getNodeRevenue(node);
  if (!effort && timeSaving === null && !revenue) {
    return null;
  }
  const locale = language.startsWith("__") ? "en" : language;
  const caption = effort ? formatEffort(effort, locale) : "";
  const percentage =
    timeSaving === null
      ? ""
      : `(${timeSaving.toLocaleString(locale, {
          maximumFractionDigits: 12,
        })}%)`;
  const income = revenue
    ? formatRevenue(getRevenuePerInterval(revenue), revenue.interval, locale)
    : "";
  const text = [caption, percentage, income].filter(Boolean).join(" ");

  // Inset the caption into the lower part of each outline.
  const { width, height, type } = node;
  let insetX = 0;
  let insetY = 0;
  switch (type) {
    case "diamond":
      insetX = width / 4;
      insetY = height / 4;
      break;
    case "ellipse":
      insetX = width * 0.15;
      insetY = height * 0.15;
      break;
    case "capsule": {
      const capHeight = getCapsuleRenderableHeight(height);
      insetX = Math.min(width, capHeight) / 4;
      insetY = (height - capHeight) / 2 + capHeight * 0.07;
      break;
    }
    case "parallelogram":
      insetX = Math.min(20, width / 4);
      break;
  }
  const label = layoutLabel(text, width, height, insetX, insetY);
  cache.set(node, { version: node.version, language, label });
  return label;
};

const sumFrameEffort = (elements: Iterable<ExcalidrawElement>) => {
  const frames = new Map<
    string,
    {
      count: number;
      totals: Map<EffortInterval, NodeEffort>;
      revenue: Map<EffortInterval, number>;
    }
  >();
  for (const element of elements) {
    if (
      !element.frameId ||
      element.isDeleted ||
      !isFlowchartNodeElement(element)
    ) {
      continue;
    }
    const effort = getNodeEffort(element);
    const hasEffort = effort && (effort.minutes > 0 || effort.extraCost > 0);
    const revenue = getNodeRevenue(element);
    if (!hasEffort && !revenue) {
      continue;
    }
    let frame = frames.get(element.frameId);
    if (!frame) {
      frame = { count: 0, totals: new Map(), revenue: new Map() };
      frames.set(element.frameId, frame);
    }
    if (revenue) {
      frame.revenue.set(
        revenue.interval,
        (frame.revenue.get(revenue.interval) ?? 0) +
          getRevenuePerInterval(revenue),
      );
    }
    if (!hasEffort) {
      continue;
    }
    frame.count++;
    const total = frame.totals.get(effort.interval);
    if (total) {
      total.minutes += effort.minutes;
      total.extraCost += effort.extraCost;
    } else {
      frame.totals.set(effort.interval, { ...effort });
    }
  }
  return frames;
};

// Collect all assigned steps once per render, including those outside the viewport.
export const createFrameEffortLabelGetter = (
  elements: Iterable<ExcalidrawElement>,
) => {
  let summaries: ReturnType<typeof sumFrameEffort>;
  return (frame: ExcalidrawFrameElement) => {
    summaries ??= sumFrameEffort(elements);
    const summary = summaries.get(frame.id);
    if (!summary) {
      return null;
    }
    const language = getLanguage().code;
    const locale = language.startsWith("__") ? "en" : language;
    const parts: string[] = [];
    if (summary.count) {
      parts.push(
        summary.count === 1
          ? t("roi.caption.oneStepWithEffort")
          : t("roi.caption.stepsWithEffort", { count: summary.count }),
      );
    }
    for (const interval of roiIntervals) {
      const effort = summary.totals.get(interval);
      if (effort) {
        parts.push(formatEffort(effort, locale));
      }
      const revenue = summary.revenue.get(interval);
      if (revenue !== undefined) {
        parts.push(formatRevenue(revenue, interval, locale));
      }
    }
    return layoutLabel(parts.join(", "), frame.width, frame.height);
  };
};
