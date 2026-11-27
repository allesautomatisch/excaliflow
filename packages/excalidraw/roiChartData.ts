import { t } from "./i18n";

import type { calculateFrameRoi } from "./flowchartRoi";

export const roiChartData = (
  totals: ReturnType<typeof calculateFrameRoi>,
  investment: number,
) => {
  const { currentMonthly, futureMonthly } = totals;
  const peak = Math.max(
    1,
    currentMonthly * 12,
    investment + futureMonthly * 12,
  );
  const magnitude = 10 ** Math.floor(Math.log10(peak));
  const ceiling = (Math.ceil((peak / magnitude) * 2) / 2) * magnitude;
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((fraction) => ceiling * fraction);
  const series = [
    {
      name: t("roi.current"),
      color: "#f52c65",
      start: 0,
      monthly: currentMonthly,
    },
    {
      name: t("roi.future"),
      color: "#00996e",
      start: investment,
      monthly: futureMonthly,
    },
  ];
  return { ceiling, ticks, series };
};
