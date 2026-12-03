import { MIME_TYPES, randomId, SVG_NS } from "@excalidraw/common";

import { loadHTMLImageElement } from "@excalidraw/element/image";

import { getDataURL_sync } from "../data/blob";
import { getAnnualResult, ROI_CARD_WIDTH } from "../flowchartRoi";
import { getLanguage, t } from "../i18n";
import {
  getRoiCardLabel,
  getRoiChartTitle,
  roiChartData,
} from "../roiChartData";

import type { ChartMetric } from "../roiChartData";
import type { getRoiCards } from "../flowchartRoi";

type Card = ReturnType<typeof getRoiCards>[number];

const svg = <K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, number | string>,
  content?: string,
) => {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, String(value));
  }
  if (content !== undefined) {
    el.textContent = content;
  }
  return el;
};

const chartHeight = 188;
export const getRoiSvgHeight = (card: Card) =>
  card.totals.hasRevenue ? chartHeight * 2 + 58 : chartHeight;

export const renderRoiCardSvg = (
  card: Card,
  x: number,
  y: number,
  dark: boolean,
) => {
  const { totals, settings } = card;
  const locale = getLanguage().code;
  const euro = new Intl.NumberFormat(locale.startsWith("__") ? "en" : locale, {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });

  const cardLabel = getRoiCardLabel(settings, totals.hasRevenue);
  const gridColor = dark ? "#52525b" : "#dedee4";
  const group = svg("g", {
    transform: `translate(${x} ${y})`,
    "font-family": "sans-serif",
    "font-size": 11,
    fill: dark ? "#eee" : "#222",
    "aria-label": cardLabel,
  });
  group.append(
    svg("title", {}, cardLabel),
    svg("rect", {
      x: 0.5,
      y: 0.5,
      width: ROI_CARD_WIDTH - 1,
      height: getRoiSvgHeight(card) - 1,
      rx: 8,
      fill: dark ? "#232329" : "#fff",
      stroke: gridColor,
    }),
  );
  group.append(renderChart(card, euro, "cost", gridColor));
  if (totals.hasRevenue) {
    const revenue = renderChart(card, euro, "revenue", gridColor);
    revenue.setAttribute("transform", `translate(0 ${chartHeight})`);
    const result = getAnnualResult(totals, settings);
    const y = chartHeight * 2 + 13;
    group.append(
      revenue,
      svg("text", { x: 16, y, "font-weight": "bold" }, t("roi.resultTitle")),
      svg(
        "text",
        { x: 16, y: y + 16 },
        `${t("roi.current")} ${euro.format(result.current)}`,
      ),
      svg(
        "text",
        { x: 16, y: y + 32 },
        `${t("roi.future")} ${euro.format(result.future)}`,
      ),
    );
  }
  return group;
};

const renderChart = (
  card: Card,
  euro: Intl.NumberFormat,
  metric: ChartMetric,
  gridColor: string,
) => {
  const { totals, settings } = card;
  const { ceiling, ticks, series, formatAmount } = roiChartData(
    totals,
    settings,
    euro,
    null,
    metric,
  );
  const group = svg("g", {});
  const inset = 16;
  const right = ROI_CARD_WIDTH - inset;
  group.append(
    svg(
      "text",
      { x: inset, y: 23, "font-size": 13, "font-weight": "bold" },
      getRoiChartTitle(settings, metric),
    ),
  );
  if (metric === "cost") {
    group.append(
      svg(
        "text",
        { x: right, y: 23, "text-anchor": "end" },
        t(totals.nodes === 1 ? "roi.oneStep" : "roi.steps", {
          count: totals.nodes,
        }),
      ),
    );
  }
  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = "10px sans-serif";
  const left =
    inset +
    Math.max(
      ...ticks.map((tick) => measure.measureText(formatAmount(tick)).width),
    ) +
    6;
  const bottom = 158;
  const amountY = (amount: number) => bottom - (amount / ceiling) * 88;
  const defs = svg("defs", {});
  group.append(defs);
  for (const tick of ticks) {
    const y = amountY(tick);
    group.append(
      svg("line", { x1: left, y1: y, x2: right, y2: y, stroke: gridColor }),
      svg(
        "text",
        { x: inset, y, "dominant-baseline": "middle", "font-size": 10 },
        formatAmount(tick),
      ),
    );
  }
  series.forEach((entry, i) => {
    const { name, color, start, monthly, legendAmount, legendSuffix } = entry;
    const end = start + monthly * 12;
    const legendY = 41 + i * 15;
    group.append(
      svg("circle", { cx: inset + 4, cy: legendY - 4, r: 3.5, fill: color }),
      svg(
        "text",
        { x: inset + 14, y: legendY },
        `${name} ${legendAmount} ${legendSuffix}`.trimEnd(),
      ),
    );
    const id = `roi-fill-${randomId()}`;
    const gradient = svg("linearGradient", { id, x2: 0, y2: 1 });
    gradient.append(
      svg("stop", { offset: 0, "stop-color": color, "stop-opacity": 0.24 }),
      svg("stop", { offset: 1, "stop-color": color, "stop-opacity": 0.015 }),
    );
    defs.append(gradient);
    const line = `M${left} ${amountY(start)} L${right} ${amountY(end)}`;
    group.append(
      svg("path", {
        d: `${line} V${bottom} H${left} Z`,
        fill: `url(#${id})`,
      }),
      svg("path", {
        d: line,
        fill: "none",
        stroke: color,
        "stroke-width": 2.3,
      }),
    );
  });
  for (const month of [3, 6, 9, 12]) {
    group.append(
      svg(
        "text",
        {
          x: left + ((right - left) * month) / 12,
          y: 176,
          "font-size": 10,
          "text-anchor": month === 12 ? "end" : "middle",
        },
        t("roi.months", { count: month }),
      ),
    );
  }
  return group;
};

// Rasterize the same self-contained card as SVG at the requested pixel density.
export const drawRoiCardOnCanvas = async (
  context: CanvasRenderingContext2D,
  card: Card,
  x: number,
  y: number,
  scale: number,
  dark: boolean,
) => {
  const height = getRoiSvgHeight(card);
  const root = svg("svg", {
    width: Math.ceil(ROI_CARD_WIDTH * scale),
    height: Math.ceil(height * scale),
    viewBox: `0 0 ${ROI_CARD_WIDTH} ${height}`,
  });
  root.append(renderRoiCardSvg(card, 0, 0, dark));
  const image = await loadHTMLImageElement(
    getDataURL_sync(
      new XMLSerializer().serializeToString(root),
      MIME_TYPES.svg,
    ),
  );
  context.drawImage(image, x, y, ROI_CARD_WIDTH, height);
};
