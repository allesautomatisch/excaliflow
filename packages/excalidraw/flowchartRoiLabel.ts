import { getLineWidth } from "@excalidraw/element/textMeasurements";
import { getCapsuleRenderableHeight } from "@excalidraw/element/utils";

import type {
  ExcalidrawFlowchartNodeElement,
  FontString,
} from "@excalidraw/element/types";

import { getNodeEffort, getNodeTimeSaving } from "./flowchartRoi";
import { getLanguage, t } from "./i18n";

import type { NodeEffort } from "./flowchartRoi";

const baseSize = 12;
const effortFontFamily = "sans-serif";

type Label = {
  text: string;
  fontSize: number;
  fontFamily: string;
  x: number;
  y: number;
};
const cache = new WeakMap<
  ExcalidrawFlowchartNodeElement,
  {
    version: number;
    language: string;
    label: Label;
  }
>();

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
    values.push(
      new Intl.NumberFormat(locale, {
        style: "currency",
        currency: "EUR",
        minimumFractionDigits: 0,
        maximumFractionDigits: 12,
      }).format(effort.extraCost),
    );
  }
  const interval = t(`roi.caption.${effort.interval}`);
  return `${values.join(` ${t("roi.and")} `)} / ${interval}`;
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
  if (!effort && timeSaving === null) {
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
  const text = [caption, percentage].filter(Boolean).join(" ");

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
  const label = {
    text,
    fontSize,
    fontFamily: effortFontFamily,
    x,
    y: height - insetY - padding,
  };
  cache.set(node, { version: node.version, language, label });
  return label;
};
