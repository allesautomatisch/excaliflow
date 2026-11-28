import { t } from "./i18n";

import type { calculateFrameRoi, RoiSettings } from "./flowchartRoi";

export type ChartMetric = "cost" | "revenue";

export const roiChartData = (
  totals: ReturnType<typeof calculateFrameRoi>,
  settings: RoiSettings,
  euro: Intl.NumberFormat,
  month: number | null = null,
  metric: ChartMetric = "cost",
) => {
  const isRevenue = metric === "revenue";
  const currentMonthly = isRevenue
    ? totals.currentRevenue
    : totals.currentMonthly;
  const futureMonthly = isRevenue ? totals.futureRevenue : totals.futureMonthly;
  const start = isRevenue ? 0 : settings.investment;
  const shownMonth = month ?? 12;
  const currentAmount = Math.round(currentMonthly * shownMonth);
  const series = [
    {
      name: t("roi.current"),
      color: "#f52c65",
      start: 0,
      monthly: currentMonthly,
      legendAmount: euro.format(currentAmount),
      legendSuffix: "",
    },
  ];
  if (totals.showAutomation) {
    const automationAmount = Math.round(start + futureMonthly * shownMonth);
    const recurringAmount = Math.round(futureMonthly * 12);
    let legendSuffix = "";
    if (month !== null) {
      const difference = automationAmount - currentAmount;
      const higherLabel = isRevenue ? "roi.amountMore" : "roi.additionalCost";
      const lowerLabel = isRevenue ? "roi.amountLess" : "roi.amountSaved";
      legendSuffix = t(difference > 0 ? higherLabel : lowerLabel, {
        amount: euro.format(Math.abs(difference)),
      });
    } else if (automationAmount !== recurringAmount) {
      legendSuffix = t("roi.annualCost", {
        amount: euro.format(recurringAmount),
      });
    }
    series.push({
      name: t("roi.future"),
      color: "#00996e",
      start,
      monthly: futureMonthly,
      legendAmount: euro.format(automationAmount),
      legendSuffix,
    });
  }
  const peak = Math.max(
    1,
    ...series.map(({ start, monthly }) => start + monthly * 12),
  );
  const magnitude = 10 ** Math.floor(Math.log10(peak));
  const ceiling = (Math.ceil((peak / magnitude) * 2) / 2) * magnitude;
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((fraction) => ceiling * fraction);
  return { ceiling, ticks, series };
};
