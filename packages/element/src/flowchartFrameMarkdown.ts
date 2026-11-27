import {
  calculateFrameRoi,
  defaultEffort,
  getNodeEffort,
  getNodeTimeSaving,
  getRoiSettings,
  showsAutomationCosts,
} from "./flowchartRoi";

import type {
  ExcalidrawFrameElement,
  ExcalidrawFlowchartNodeElement,
} from "./types";

const money = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 12 });
const intervals = { run: "Durchlauf", day: "Arbeitstag", month: "Monat" };

export type MarkdownFrame = {
  frame: ExcalidrawFrameElement;
  title: string;
  steps: { element: ExcalidrawFlowchartNodeElement; name: string }[];
};

export const frameMarkdown = ({ frame, title, steps }: MarkdownFrame) => {
  const count = steps.length;
  const lines = [
    `### ${title} (${count} ${count === 1 ? "Schritt" : "Schritte"})`,
  ];
  if (frame.customData?.roiEnabled !== true) {
    if (count) {
      lines.push("", ...steps.map(({ name }) => `- ${name}`));
    }
    return lines;
  }

  const settings = getRoiSettings(frame);
  const totals = calculateFrameRoi(
    steps.map(({ element }) => element),
    settings,
  );
  const currentYear = totals.currentMonthly * 12;
  lines.push(
    "",
    "**ROI-Annahmen**",
    "",
    `- Stundensatz: ${money.format(settings.hourlyRate)}`,
    `- Durchläufe pro Monat: ${number.format(settings.runs)}`,
    `- Arbeitstage pro Monat: ${number.format(settings.workdays)}`,
    `- Einmalige Einrichtung: ${money.format(settings.investment)}`,
    `- Eingesparte Arbeitszeit (Frame): ${number.format(
      settings.timeSaving,
    )} %`,
    "",
    "| Kosten | Im ersten Jahr | Pro Folgejahr |",
    "| --- | ---: | ---: |",
    `| Ist-Zustand | ${money.format(currentYear)} | ${money.format(
      currentYear,
    )} |`,
  );
  if (showsAutomationCosts(settings)) {
    const ongoing = totals.futureMonthly * 12;
    const firstYear = settings.investment + ongoing;
    lines.push(
      `| Mit Automation | ${money.format(firstYear)} | ${money.format(
        ongoing,
      )} |`,
      `| Ersparnis | ${money.format(currentYear - firstYear)} | ${money.format(
        currentYear - ongoing,
      )} |`,
    );
  }
  if (count) {
    lines.push(
      "",
      "| Schritt | Arbeitszeit | Zusatzkosten | Je | Eingesparte Arbeitszeit |",
      "| --- | ---: | ---: | --- | ---: |",
    );
    for (const { element, name } of steps) {
      const effort = getNodeEffort(element) ?? defaultEffort;
      const override = getNodeTimeSaving(element);
      const saving = number.format(override ?? settings.timeSaving);
      const cell = name.replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
      lines.push(
        `| ${cell} | ${number.format(effort.minutes)} min | ${money.format(
          effort.extraCost,
        )} | ${intervals[effort.interval]} | ${saving} % (${
          override === null ? "Frame" : "Schritt"
        }) |`,
      );
    }
  }
  return lines;
};
