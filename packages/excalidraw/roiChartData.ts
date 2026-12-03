import { t } from "./i18n";

import type { calculateFrameRoi, RoiSettings } from "./flowchartRoi";

export type ChartMetric = "cost" | "revenue";

export const getRoiCardLabel = (settings: RoiSettings, hasRevenue: boolean) =>
  settings.costUnit === "hours"
    ? t(hasRevenue ? "roi.hoursAndRevenue" : "roi.hoursChart")
    : t(hasRevenue ? "roi.costAndRevenue" : "roi.chart");

export const getRoiChartTitle = (
  settings: RoiSettings,
  metric: ChartMetric,
) => {
  if (metric === "revenue") {
    return t("roi.revenueTitle");
  }
  return t(settings.costUnit === "hours" ? "roi.hoursTitle" : "roi.title");
};

export const roiChartData = (
  totals: ReturnType<typeof calculateFrameRoi>,
  settings: RoiSettings,
  euro: Intl.NumberFormat,
  month: number | null = null,
  metric: ChartMetric = "cost",
) => {
  const isRevenue = metric === "revenue";
  const isHours = !isRevenue && settings.costUnit === "hours";
  let currentMonthly = totals.currentMonthly;
  let futureMonthly = totals.futureMonthly;
  if (isRevenue) {
    currentMonthly = totals.currentRevenue;
    futureMonthly = totals.futureRevenue;
  } else if (isHours) {
    currentMonthly = totals.currentMonthlyHours;
    futureMonthly = totals.futureMonthlyHours;
  }
  const formatAmount = isHours
    ? new Intl.NumberFormat(euro.resolvedOptions().locale, {
        style: "unit",
        unit: "hour",
        unitDisplay: "short",
        maximumFractionDigits: 2,
      }).format
    : euro.format;
  const start = isRevenue || isHours ? 0 : settings.investment;
  const shownMonth = month ?? 12;
  const legendValue = (value: number) => (isHours ? value : Math.round(value));
  const currentAmount = legendValue(currentMonthly * shownMonth);
  const series = [
    {
      name: t("roi.current"),
      color: "#f52c65",
      start: 0,
      monthly: currentMonthly,
      legendAmount: formatAmount(currentAmount),
      legendSuffix: "",
    },
  ];
  if (totals.showAutomation) {
    const automationAmount = legendValue(start + futureMonthly * shownMonth);
    const recurringAmount = legendValue(futureMonthly * 12);
    let legendSuffix = "";
    if (month !== null) {
      const difference = automationAmount - currentAmount;
      const higherLabel =
        isRevenue || isHours ? "roi.amountMore" : "roi.additionalCost";
      const lowerLabel = isRevenue ? "roi.amountLess" : "roi.amountSaved";
      legendSuffix = t(difference > 0 ? higherLabel : lowerLabel, {
        amount: formatAmount(Math.abs(difference)),
      });
    } else if (automationAmount !== recurringAmount) {
      legendSuffix = t("roi.annualCost", {
        amount: formatAmount(recurringAmount),
      });
    }
    series.push({
      name: t("roi.future"),
      color: "#00996e",
      start,
      monthly: futureMonthly,
      legendAmount: formatAmount(automationAmount),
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
  return { ceiling, ticks, series, formatAmount };
};
