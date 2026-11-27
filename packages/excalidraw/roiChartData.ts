import { showsAutomationCosts } from "./flowchartRoi";
import { t } from "./i18n";

import type { calculateFrameRoi, RoiSettings } from "./flowchartRoi";

export const roiChartData = (
  totals: ReturnType<typeof calculateFrameRoi>,
  settings: RoiSettings,
  euro: Intl.NumberFormat,
) => {
  const { currentMonthly, futureMonthly } = totals;
  const series = [
    {
      name: t("roi.current"),
      color: "#f52c65",
      start: 0,
      monthly: currentMonthly,
      legendSuffix: "",
    },
  ];
  if (showsAutomationCosts(settings)) {
    series.push({
      name: t("roi.future"),
      color: "#00996e",
      start: settings.investment,
      monthly: futureMonthly,
      legendSuffix: t("roi.annualCost", {
        amount: euro.format(futureMonthly * 12),
      }),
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
