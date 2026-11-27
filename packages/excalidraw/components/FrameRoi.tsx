import { useMemo, useState } from "react";

import { randomId, sceneCoordsToViewportCoords } from "@excalidraw/common";

import type { Scene } from "@excalidraw/element";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import {
  defaultEffort,
  getNodeEffort,
  getNodeTimeSaving,
  getRoiCards,
  ROI_CARD_WIDTH,
  ROI_CARD_GAP,
} from "../flowchartRoi";
import { t, useI18n } from "../i18n";

import { roiChartData } from "../roiChartData";

import "./FrameRoi.scss";

import type {
  NodeEffort,
  RoiSettings,
  calculateFrameRoi,
} from "../flowchartRoi";
import type { AppState } from "../types";

const NumberField = ({
  label,
  value,
  max,
  allowNegative,
  placeholder,
  onClear,
  onChange,
}: {
  label: string;
  value: number | null;
  max?: number;
  allowNegative?: boolean;
  placeholder?: string;
  onClear?: () => void;
  onChange: (value: number) => void;
}) => {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="number"
      aria-label={label}
      min={allowNegative ? undefined : 0}
      placeholder={placeholder}
      max={max}
      step="any"
      value={draft ?? value ?? ""}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onBlur={(event) => {
        const input = event.currentTarget;
        if (draft === "" && input.validity.valid) {
          onClear?.();
        } else if (
          input.validity.valid &&
          Number.isFinite(input.valueAsNumber) &&
          draft !== null
        ) {
          onChange(input.valueAsNumber);
        }
        setDraft(null);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
    />
  );
};

const effortFields = [
  { key: "minutes", unit: "min", presets: [5, 15, 30] },
  { key: "extraCost", unit: "€", presets: [0, 1, 5] },
] as const;

export const NodeEffortEditor = ({
  node,
  onTimeSavingChange,
  onChange,
}: {
  node: ExcalidrawElement;
  onChange: (value: NodeEffort) => void;
  onTimeSavingChange: (value: number | null) => void;
}) => {
  const configured = getNodeEffort(node);
  const effort = configured ?? defaultEffort;
  return (
    <details
      className="roi-effort roi-controls"
      onKeyDown={(event) => {
        if (event.key !== "Escape") {
          event.stopPropagation();
        }
      }}
    >
      <summary>
        <strong>{t("roi.effort")}</strong>
        <small>
          {configured
            ? `${effort.minutes} min · ${effort.extraCost} € · ${t(
                `roi.${effort.interval}`,
              )}`
            : t("roi.example")}
        </small>
      </summary>
      {effortFields.map(({ key, unit, presets }) => (
        <div key={key} className="roi-field">
          <span>
            {t(`roi.${key}`)} ({unit})
          </span>
          <div className="roi-options">
            {presets.map((v) => (
              <button
                type="button"
                key={v}
                aria-pressed={configured !== null && effort[key] === v}
                onClick={() => onChange({ ...effort, [key]: v })}
              >
                {v}
              </button>
            ))}
            <NumberField
              label={t(`roi.${key}`)}
              value={effort[key]}
              onChange={(v) => onChange({ ...effort, [key]: v })}
            />
          </div>
        </div>
      ))}
      <div className="roi-field">
        <span>{t("roi.interval")}</span>
        <div className="roi-options">
          {(["run", "day", "month"] as const).map((interval) => (
            <button
              key={interval}
              type="button"
              aria-pressed={effort.interval === interval}
              onClick={() => onChange({ ...effort, interval })}
            >
              {t(`roi.${interval}`)}
            </button>
          ))}
        </div>
      </div>
      <label className="roi-field roi-node-saving">
        {t("roi.timeSaving")}
        <NumberField
          label={t("roi.timeSaving")}
          value={getNodeTimeSaving(node)}
          placeholder={t("roi.frameDefault")}
          allowNegative
          max={100}
          onClear={() => onTimeSavingChange(null)}
          onChange={onTimeSavingChange}
        />
      </label>
    </details>
  );
};

const settingsFields = [
  "hourlyRate",
  "runs",
  "workdays",
  "investment",
  "timeSaving",
] as const;

const RoiChart = ({
  totals,
  investment,
}: {
  totals: ReturnType<typeof calculateFrameRoi>;
  investment: number;
}) => {
  const { langCode } = useI18n();
  const euro = useMemo(
    () =>
      new Intl.NumberFormat(langCode.startsWith("__") ? "en" : langCode, {
        style: "currency",
        currency: "EUR",
        maximumFractionDigits: 0,
      }),
    [langCode],
  );
  const [gradientId] = useState(randomId);
  const [month, setMonth] = useState<number | null>(null);
  const { ceiling, ticks, series } = roiChartData(totals, investment);
  const left = 3;
  const right = 349;
  const top = 12;
  const bottom = 109;
  const x = (m: number) => left + ((right - left) * m) / 12;
  const y = (cost: number) => bottom - (cost / ceiling) * (bottom - top);
  return (
    <>
      <div className="roi-legend">
        {series.map(({ name, color, start, monthly }) => (
          <span key={name}>
            <i style={{ background: color }} />
            {name} <b>{euro.format(start + monthly * (month ?? 12))}</b>
          </span>
        ))}
      </div>
      <div className="roi-plot">
        <div className="roi-axis-labels">
          {ticks.map((cost) => (
            <span key={cost} style={{ top: `${(y(cost) / 136) * 100}%` }}>
              {euro.format(cost)}
            </span>
          ))}
        </div>
        <svg
          viewBox="0 0 352 136"
          role="img"
          aria-label={t("roi.chart")}
          onPointerLeave={() => setMonth(null)}
          onPointerMove={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            const svgX = ((event.clientX - bounds.left) * 352) / bounds.width;
            setMonth(
              Math.min(
                12,
                Math.max(0, Math.round(((svgX - left) / (right - left)) * 12)),
              ),
            );
          }}
        >
          <defs>
            {series.map(({ color }, i) => (
              <linearGradient
                key={color}
                id={`roi-${gradientId}-${i}`}
                x2="0"
                y2="1"
              >
                <stop stopColor={color} stopOpacity=".24" />
                <stop offset="1" stopColor={color} stopOpacity=".015" />
              </linearGradient>
            ))}
          </defs>
          {ticks.map((cost) => (
            <line
              key={cost}
              className="roi-grid"
              x1={left}
              x2={right}
              y1={y(cost)}
              y2={y(cost)}
            />
          ))}
          {series.map(({ color, start, monthly }, i) => {
            const line = `M${left} ${y(start)} L${right} ${y(
              start + monthly * 12,
            )}`;
            return (
              <g key={color}>
                <path
                  fill={`url(#roi-${gradientId}-${i})`}
                  d={`${line} V${bottom} H${left} Z`}
                />
                <path d={line} stroke={color} strokeWidth="2.3" fill="none" />
              </g>
            );
          })}
          {[3, 6, 9, 12].map((m) => (
            <text
              key={m}
              x={x(m)}
              y={128}
              textAnchor={m === 12 ? "end" : "middle"}
            >
              {t("roi.months", { count: m })}
            </text>
          ))}
          {month !== null && (
            <g>
              <line
                className="roi-cursor"
                x1={x(month)}
                x2={x(month)}
                y1={top}
                y2={bottom}
              />
              {series.map(({ start, monthly, color }) => (
                <circle
                  key={color}
                  cx={x(month)}
                  cy={y(start + monthly * month)}
                  r="3"
                  fill={color}
                />
              ))}
              <text
                x={x(month) + (month < 9 ? 5 : -5)}
                y={top}
                textAnchor={month < 9 ? "start" : "end"}
              >
                {t("roi.monthLabel", { count: month })}
              </text>
            </g>
          )}
        </svg>
      </div>
    </>
  );
};

export const FrameRoiCards = ({
  scene,
  sceneNonce,
  appState,
  onChange,
}: {
  scene: Scene;
  sceneNonce: number | undefined;
  appState: AppState;
  onChange: (frame: ExcalidrawElement, settings: RoiSettings) => void;
}) => {
  const cards = useMemo(() => {
    return getRoiCards(
      scene.getNonDeletedFramesLikes(),
      scene.getNonDeletedElements(),
    );
    // The scene mutates in place. Its nonce invalidates totals after each edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, sceneNonce]);

  return (
    <>
      {cards.map(({ frame, settings, totals }) => {
        const { x, y } = sceneCoordsToViewportCoords(
          { sceneX: frame.x + frame.width + ROI_CARD_GAP, sceneY: frame.y },
          appState,
        );
        return (
          <section
            key={frame.id}
            aria-label={t("roi.chart")}
            className="roi-card roi-controls"
            onKeyDown={(event) => event.stopPropagation()}
            style={{
              width: ROI_CARD_WIDTH,
              left: x - appState.offsetLeft,
              top: y - appState.offsetTop,
              transform: `scale(${appState.zoom.value})`,
            }}
          >
            <header>
              <strong>{t("roi.title")}</strong>
              <span>
                {t(totals.nodes === 1 ? "roi.oneNode" : "roi.nodes", {
                  count: totals.nodes,
                })}
              </span>
            </header>
            <RoiChart totals={totals} investment={settings.investment} />
            {totals.exampleNodes > 0 && (
              <small className="roi-example">
                {t("roi.exampleNodes", {
                  count: totals.exampleNodes,
                  minutes: defaultEffort.minutes,
                })}
              </small>
            )}
            {!appState.viewModeEnabled && !frame.locked && (
              <details>
                <summary>{t("roi.settings")}</summary>
                {settingsFields.map((key) => (
                  <label key={key}>
                    {t(`roi.${key}`)}
                    <NumberField
                      label={t(`roi.${key}`)}
                      value={settings[key]}
                      allowNegative={key === "timeSaving"}
                      max={key === "timeSaving" ? 100 : undefined}
                      onChange={(v) =>
                        onChange(frame, { ...settings, [key]: v })
                      }
                    />
                  </label>
                ))}
              </details>
            )}
          </section>
        );
      })}
    </>
  );
};
