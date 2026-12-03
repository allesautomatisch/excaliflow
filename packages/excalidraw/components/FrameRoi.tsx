import { Fragment, useLayoutEffect, useMemo, useRef, useState } from "react";

import {
  randomId,
  sceneCoordsToViewportCoords,
  viewportCoordsToSceneCoords,
} from "@excalidraw/common";

import type { Scene } from "@excalidraw/element";
import type { ExcalidrawElement } from "@excalidraw/element/types";

import {
  defaultEffort,
  defaultRevenue,
  getNodeRevenue,
  getAnnualResult,
  getNodeEffort,
  getNodeTimeSaving,
  getRoiCards,
  roiIntervals,
  ROI_CARD_WIDTH,
} from "../flowchartRoi";
import { t, useI18n } from "../i18n";

import { getRoiCardPosition, snapRoiCard } from "../roiCardPlacement";

import {
  getRoiCardLabel,
  getRoiChartTitle,
  roiChartData,
} from "../roiChartData";

import "./FrameRoi.scss";

import type {
  NodeEffort,
  NodeRevenue,
  RoiSettings,
  calculateFrameRoi,
} from "../flowchartRoi";
import type { ChartMetric } from "../roiChartData";
import type { RoiCardPlacement } from "../roiCardPlacement";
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

const revenuePriceLabels = {
  run: "roi.price",
  day: "roi.dailyRevenue",
  month: "roi.monthlyRevenue",
} as const;

export type RoiShortcutField = "minutes" | "timeSaving";
export type NodeRoiChanges = {
  roiEffort?: NodeEffort;
  roiRevenue?: NodeRevenue | null;
  roiTimeSaving?: number | null;
};

export const NodeRoiQuickEditor = ({
  node,
  field,
  onSave,
  onClose,
}: {
  node: ExcalidrawElement;
  field: RoiShortcutField;
  onSave: (changes: NodeRoiChanges) => void;
  onClose: () => void;
}) => {
  const initialInput = useRef<HTMLInputElement>(null);
  const effort = getNodeEffort(node) ?? defaultEffort;
  const timeSaving = getNodeTimeSaving(node);
  const edited = useRef(new Set<string>());
  useLayoutEffect(() => {
    initialInput.current?.focus();
    initialInput.current?.select();
  }, [field]);

  return (
    <form
      className="excalidraw-flowchart-shape-picker roi-controls roi-quick-editor"
      aria-label={t("roi.effort")}
      onChange={(event) =>
        edited.current.add(
          (event.target as HTMLInputElement | HTMLSelectElement).name,
        )
      }
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.currentTarget.requestSubmit();
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const changes: NodeRoiChanges = {};
        if (
          edited.current.has("minutes") ||
          edited.current.has("extraCost") ||
          edited.current.has("interval")
        ) {
          changes.roiEffort = {
            minutes: Number(values.get("minutes")),
            extraCost: Number(values.get("extraCost")),
            interval: values.get("interval") as NodeEffort["interval"],
          };
        }
        if (edited.current.has("timeSaving")) {
          changes.roiTimeSaving =
            values.get("timeSaving") === ""
              ? null
              : Number(values.get("timeSaving"));
        }
        if (Object.keys(changes).length) {
          onSave(changes);
        }
        onClose();
      }}
    >
      <strong>{t("roi.effort")}</strong>
      {effortFields.map(({ key, unit }) => (
        <label key={key}>
          {t(`roi.${key}`)} ({unit})
          <input
            name={key}
            type="number"
            min="0"
            step="any"
            required
            ref={key === field ? initialInput : undefined}
            defaultValue={effort[key]}
          />
        </label>
      ))}
      <label>
        {t("roi.interval")}
        <select name="interval" defaultValue={effort.interval}>
          {roiIntervals.map((interval) => (
            <option key={interval} value={interval}>
              {t(`roi.${interval}`)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("roi.timeSaving")}
        <input
          name="timeSaving"
          type="number"
          max="100"
          step="any"
          ref={field === "timeSaving" ? initialInput : undefined}
          defaultValue={timeSaving ?? ""}
          placeholder={t("roi.frameDefault")}
        />
      </label>
      <button type="submit">{t("buttons.done")}</button>
    </form>
  );
};

export const NodeRevenueEditor = ({
  node,
  onChange,
}: {
  node: ExcalidrawElement;
  onChange: (revenue: NodeRevenue | null) => void;
}) => {
  const configured = getNodeRevenue(node);
  const revenue = configured ?? defaultRevenue;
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
        <strong>{t("roi.income")}</strong>
      </summary>
      <div className="roi-field">
        <span>{t("roi.interval")}</span>
        <div className="roi-options">
          {roiIntervals.map((interval) => (
            <button
              type="button"
              key={interval}
              aria-pressed={revenue.interval === interval}
              onClick={() => onChange({ ...revenue, interval })}
            >
              {t(`roi.${interval}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="roi-revenue-fields">
        <span />
        <strong>{t("roi.current")}</strong>
        <strong>{t("roi.future")}</strong>
        {(["price", "conversion"] as const).map((key) => {
          if (key === "conversion" && revenue.interval !== "run") {
            return null;
          }
          const override =
            key === "price" ? "automationPrice" : "automationConversion";
          const label = t(
            key === "price"
              ? revenuePriceLabels[revenue.interval]
              : "roi.conversion",
          );
          const max = key === "conversion" ? 100 : undefined;
          return (
            <Fragment key={key}>
              <span>{label}</span>
              <NumberField
                label={`${label} · ${t("roi.current")}`}
                max={max}
                value={revenue[key]}
                onClear={() =>
                  onChange({ ...revenue, [key]: defaultRevenue[key] })
                }
                onChange={(v) => onChange({ ...revenue, [key]: v })}
              />
              <NumberField
                label={`${label} · ${t("roi.future")}`}
                max={max}
                value={revenue[override]}
                placeholder={String(revenue[key])}
                onClear={() => onChange({ ...revenue, [override]: null })}
                onChange={(v) => onChange({ ...revenue, [override]: v })}
              />
            </Fragment>
          );
        })}
      </div>
      {configured && (
        <button type="button" onClick={() => onChange(null)}>
          {t("roi.removeIncome")}
        </button>
      )}
    </details>
  );
};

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
      <summary
        title={`${t("roi.minutes")} (M) · ${t("roi.timeSaving")} (Shift+M)`}
      >
        <strong>{t("roi.effort")}</strong>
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
          {roiIntervals.map((interval) => (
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
  "automationRuns",
  "workdays",
  "investment",
  "timeSaving",
] as const;

const RoiChart = ({
  totals,
  settings,
  euro,
  metric = "cost",
}: {
  totals: ReturnType<typeof calculateFrameRoi>;
  settings: RoiSettings;
  euro: Intl.NumberFormat;
  metric?: ChartMetric;
}) => {
  const [gradientId] = useState(randomId);
  const [month, setMonth] = useState<number | null>(null);
  const { ceiling, ticks, series, formatAmount } = roiChartData(
    totals,
    settings,
    euro,
    month,
    metric,
  );
  const left = 3;
  const right = 349;
  const top = 12;
  const bottom = 109;
  const x = (m: number) => left + ((right - left) * m) / 12;
  const y = (amount: number) => bottom - (amount / ceiling) * (bottom - top);
  return (
    <>
      <div className="roi-legend">
        {series.map(({ name, color, legendAmount, legendSuffix }) => (
          <span key={name}>
            <i style={{ background: color }} />
            {name} <b>{legendAmount}</b> {legendSuffix}
          </span>
        ))}
      </div>
      <div className="roi-plot">
        <div className="roi-axis-labels">
          {ticks.map((tick) => (
            <span key={tick} style={{ top: `${(y(tick) / 136) * 100}%` }}>
              {formatAmount(tick)}
            </span>
          ))}
        </div>
        <svg
          viewBox="0 0 352 136"
          role="img"
          aria-label={
            metric === "revenue"
              ? getRoiChartTitle(settings, metric)
              : getRoiCardLabel(settings, false)
          }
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
          {ticks.map((tick) => (
            <line
              key={tick}
              className="roi-grid"
              x1={left}
              x2={right}
              y1={y(tick)}
              y2={y(tick)}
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

type CardActions = {
  appState: AppState;
  onChange: (frame: ExcalidrawElement, settings: RoiSettings) => void;
  onMove: (frame: ExcalidrawElement, placement: RoiCardPlacement) => void;
};

export const FrameRoiCards = ({
  scene,
  sceneNonce,
  appState,
  onChange,
  onMove,
}: {
  scene: Scene;
  sceneNonce: number | undefined;
} & CardActions) => {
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
      {cards.map((card) => (
        <FrameRoiCard
          key={card.frame.id}
          card={card}
          appState={appState}
          onChange={onChange}
          onMove={onMove}
        />
      ))}
    </>
  );
};

const FrameRoiCard = ({
  card: { frame, settings, totals },
  appState,
  onChange,
  onMove,
}: CardActions & {
  card: ReturnType<typeof getRoiCards>[number];
}) => {
  const section = useRef<HTMLElement>(null);
  const [height, setHeight] = useState(0);
  const [preview, setPreview] = useState<RoiCardPlacement | null>(null);
  const drag = useRef<{
    id: number;
    grabX: number;
    grabY: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  useLayoutEffect(() => {
    const element = section.current!;
    setHeight(element.offsetHeight);
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(([entry]) =>
      setHeight(entry.borderBoxSize?.[0]?.blockSize ?? element.offsetHeight),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const position = getRoiCardPosition(frame, height, preview);
  const { x, y } = sceneCoordsToViewportCoords(
    { sceneX: position.x, sceneY: position.y },
    appState,
  );
  const movable = !frame.locked && !appState.viewModeEnabled;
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
  const result = getAnnualResult(totals, settings);
  const cancelDrag = () => {
    drag.current = null;
    setPreview(null);
  };
  const updateDrag = (event: React.PointerEvent, commit: boolean) => {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) {
      return;
    }
    event.stopPropagation();
    active.moved ||=
      Math.hypot(
        event.clientX - active.startX,
        event.clientY - active.startY,
      ) >= 3;
    if (movable && active.moved) {
      const pointer = viewportCoordsToSceneCoords(event, appState);
      const next = snapRoiCard(
        frame,
        pointer.x - active.grabX - frame.x,
        pointer.y - active.grabY - frame.y,
        height,
        appState.zoom.value,
      );
      if (commit) {
        onMove(frame, next);
      } else {
        setPreview(next);
      }
    }
    if (commit) {
      cancelDrag();
    }
  };
  return (
    <section
      ref={section}
      aria-label={getRoiCardLabel(settings, totals.hasRevenue)}
      className="roi-card roi-controls"
      onKeyDown={(event) => event.stopPropagation()}
      style={{
        width: ROI_CARD_WIDTH,
        left: x - appState.offsetLeft,
        top: y - appState.offsetTop,
        transform: `scale(${appState.zoom.value})`,
      }}
    >
      <header
        className={movable ? "roi-drag-handle" : undefined}
        onPointerDown={(event) => {
          if (!movable || !event.isPrimary || event.button !== 0) {
            return;
          }
          event.stopPropagation();
          event.preventDefault();
          const pointer = viewportCoordsToSceneCoords(event, appState);
          drag.current = {
            id: event.pointerId,
            grabX: pointer.x - position.x,
            grabY: pointer.y - position.y,
            startX: event.clientX,
            startY: event.clientY,
            moved: false,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => updateDrag(event, false)}
        onPointerUp={(event) => updateDrag(event, true)}
        onLostPointerCapture={cancelDrag}
        onPointerCancel={cancelDrag}
      >
        <strong>{getRoiChartTitle(settings, "cost")}</strong>
        <span>
          {t(totals.nodes === 1 ? "roi.oneStep" : "roi.steps", {
            count: totals.nodes,
          })}
        </span>
      </header>
      <RoiChart totals={totals} settings={settings} euro={euro} />
      {totals.hasRevenue && (
        <>
          <h4>{t("roi.revenueTitle")}</h4>
          <RoiChart
            totals={totals}
            settings={settings}
            euro={euro}
            metric="revenue"
          />
          <div className="roi-result" title={t("roi.resultHint")}>
            <strong>{t("roi.resultTitle")}</strong>
            <span>
              {t("roi.current")} <b>{euro.format(result.current)}</b>
            </span>
            <span>
              {t("roi.future")} <b>{euro.format(result.future)}</b>
            </span>
          </div>
        </>
      )}
      {!appState.viewModeEnabled && !frame.locked && (
        <details>
          <summary>{t("roi.settings")}</summary>
          <div className="roi-unit">
            <span>{t("roi.costUnit")}</span>
            <div
              className="roi-unit-options"
              role="group"
              aria-label={t("roi.costUnit")}
            >
              {(["euro", "hours"] as const).map((costUnit) => (
                <button
                  key={costUnit}
                  type="button"
                  aria-pressed={settings.costUnit === costUnit}
                  onClick={() => {
                    if (settings.costUnit !== costUnit) {
                      onChange(frame, { ...settings, costUnit });
                    }
                  }}
                >
                  {costUnit === "euro" ? "€" : t("roi.hours")}
                </button>
              ))}
            </div>
          </div>
          {settingsFields.map((key) => (
            <label key={key}>
              {t(`roi.${key}`)}
              <NumberField
                label={t(`roi.${key}`)}
                value={settings[key]}
                placeholder={
                  key === "automationRuns" ? String(settings.runs) : undefined
                }
                onClear={
                  key === "automationRuns"
                    ? () =>
                        onChange(frame, { ...settings, automationRuns: null })
                    : undefined
                }
                allowNegative={key === "timeSaving"}
                max={key === "timeSaving" ? 100 : undefined}
                onChange={(v) => onChange(frame, { ...settings, [key]: v })}
              />
            </label>
          ))}
        </details>
      )}
    </section>
  );
};
