import { t } from "./i18n";

import type { calculateFrameRoi, RoiSettings } from "./flowchartRoi";

export const roiChartData = (
  totals: ReturnType<typeof calculateFrameRoi>,
  settings: RoiSettings,
  euro: Intl.NumberFormat,
  month: number | null = null,
) => {
  const { currentMonthly, futureMonthly } = totals;
  const shownMonth = month ?? 12;
  const currentCost = Math.round(currentMonthly * shownMonth);
  const series = [
    {
      name: t("roi.current"),
      color: "#f52c65",
      start: 0,
      monthly: currentMonthly,
      legendAmount: euro.format(currentCost),
      legendSuffix: "",
    },
  ];
  if (totals.showAutomation) {
    const automationCost = Math.round(
      settings.investment + futureMonthly * shownMonth,
    );
    const annualCost = Math.round(futureMonthly * 12);
    let legendSuffix = "";
    if (month !== null) {
      const difference = currentCost - automationCost;
      legendSuffix = t(
        difference < 0 ? "roi.additionalCost" : "roi.amountSaved",
        {
          amount: euro.format(Math.abs(difference)),
        },
      );
    } else if (automationCost !== annualCost) {
      legendSuffix = t("roi.annualCost", { amount: euro.format(annualCost) });
    }
    series.push({
      name: t("roi.future"),
      color: "#00996e",
      start: settings.investment,
      monthly: futureMonthly,
      legendAmount: euro.format(automationCost),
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
