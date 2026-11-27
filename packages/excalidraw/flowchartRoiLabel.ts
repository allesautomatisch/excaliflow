import { getLineWidth } from "@excalidraw/element/textMeasurements";
import { getCapsuleRenderableHeight } from "@excalidraw/element/utils";

import type {
  ExcalidrawFlowchartNodeElement,
  FontString,
} from "@excalidraw/element/types";

import { getNodeEffort } from "./flowchartRoi";
import { getLanguage, t } from "./i18n";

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

export const getNodeEffortLabel = (node: ExcalidrawFlowchartNodeElement) => {
  if (!node.customData?.roiEffort || node.concealed) {
    return null;
  }
  const language = getLanguage().code;
  const cached = cache.get(node);
  if (cached?.version === node.version && cached.language === language) {
    return cached.label;
  }
  const effort = getNodeEffort(node);
  if (!effort) {
    return null;
  }
  const locale = language.startsWith("__") ? "en" : language;
  const values = [];
  if (effort.minutes || !effort.extraCost) {
    values.push(
      new Intl.NumberFormat(locale, {
        style: "unit",
        unit: "minute",
        unitDisplay: "long",
        maximumFractionDigits: 12,
      }).format(effort.minutes),
    );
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
  const interval = t(
    effort.interval === "day" ? "roi.perDay" : `roi.${effort.interval}`,
  );
  const text = `${values.join(` ${t("roi.and")} `)} ${interval}`;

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
