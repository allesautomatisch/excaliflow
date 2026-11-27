import { randomId, SVG_NS } from "@excalidraw/common";

import { defaultEffort, ROI_CARD_WIDTH } from "../flowchartRoi";
import { getLanguage, t } from "../i18n";
import { roiChartData } from "../roiChartData";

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

export const roiSvgHeight = ({ totals }: Card) =>
  totals.exampleNodes ? 208 : 188;

export const renderRoiCardSvg = (
  card: Card,
  x: number,
  y: number,
  dark: boolean,
) => {
  const { totals, settings } = card;
  const { ceiling, ticks, series } = roiChartData(totals, settings.investment);
  const locale = getLanguage().code;
  const euro = new Intl.NumberFormat(locale.startsWith("__") ? "en" : locale, {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });
  const gridColor = dark ? "#52525b" : "#dedee4";
  const group = svg("g", {
    transform: `translate(${x} ${y})`,
    "font-family": "sans-serif",
    "font-size": 11,
    fill: dark ? "#eee" : "#222",
    "aria-label": t("roi.chart"),
  });
  group.append(
    svg("title", {}, t("roi.chart")),
    svg("rect", {
      x: 0.5,
      y: 0.5,
      width: ROI_CARD_WIDTH - 1,
      height: roiSvgHeight(card) - 1,
      rx: 8,
      fill: dark ? "#232329" : "#fff",
      stroke: gridColor,
    }),
  );
  const inset = 16;
  const right = ROI_CARD_WIDTH - inset;
  group.append(
    svg(
      "text",
      { x: inset, y: 23, "font-size": 13, "font-weight": "bold" },
      t("roi.title"),
    ),
    svg(
      "text",
      { x: right, y: 23, "text-anchor": "end" },
      t(totals.nodes === 1 ? "roi.oneNode" : "roi.nodes", {
        count: totals.nodes,
      }),
    ),
  );
  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = "10px sans-serif";
  const left =
    inset +
    Math.max(
      ...ticks.map((tick) => measure.measureText(euro.format(tick)).width),
    ) +
    6;
  const bottom = 158;
  const costY = (cost: number) => bottom - (cost / ceiling) * 88;
  const defs = svg("defs", {});
  group.append(defs);
  for (const tick of ticks) {
    const y = costY(tick);
    group.append(
      svg("line", { x1: left, y1: y, x2: right, y2: y, stroke: gridColor }),
      svg(
        "text",
        { x: inset, y, "dominant-baseline": "middle", "font-size": 10 },
        euro.format(tick),
      ),
    );
  }
  series.forEach(({ name, color, start, monthly }, i) => {
    const end = start + monthly * 12;
    const legendY = 41 + i * 15;
    group.append(
      svg("circle", { cx: inset + 4, cy: legendY - 4, r: 3.5, fill: color }),
      svg(
        "text",
        { x: inset + 14, y: legendY },
        `${name}  ${euro.format(end)}`,
      ),
    );
    const id = `roi-fill-${randomId()}`;
    const gradient = svg("linearGradient", { id, x2: 0, y2: 1 });
    gradient.append(
      svg("stop", { offset: 0, "stop-color": color, "stop-opacity": 0.24 }),
      svg("stop", { offset: 1, "stop-color": color, "stop-opacity": 0.015 }),
    );
    defs.append(gradient);
    const line = `M${left} ${costY(start)} L${right} ${costY(end)}`;
    group.append(
      svg("path", { d: `${line} V${bottom} H${left} Z`, fill: `url(#${id})` }),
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
  if (totals.exampleNodes) {
    group.append(
      svg(
        "text",
        { x: inset, y: 196 },
        t("roi.exampleNodes", {
          count: totals.exampleNodes,
          minutes: defaultEffort.minutes,
        }),
      ),
    );
  }
  return group;
};
