import type { ExcalidrawElement } from "@excalidraw/element/types";

import { ROI_CARD_GAP, ROI_CARD_WIDTH } from "./flowchartRoi";

const anchors = ["before", "start", "end", "after"] as const;
type Axis = number | typeof anchors[number];
export type RoiCardPlacement = { x: Axis; y: Axis };

const validAxis = (value: unknown): value is Axis =>
  (typeof value === "number" && Number.isFinite(value)) ||
  anchors.some((anchor) => anchor === value);

const axisOffset = (position: Axis, frameSize: number, cardSize: number) => {
  switch (position) {
    case "before":
      return -cardSize - ROI_CARD_GAP;
    case "after":
      return frameSize + ROI_CARD_GAP;
    case "start":
      return 0;
    case "end":
      return frameSize - cardSize;
    default:
      return position;
  }
};

export const getRoiCardPosition = (
  frame: ExcalidrawElement,
  height: number,
  preview?: RoiCardPlacement | null,
) => {
  const placement = preview ?? frame.customData?.roiPlacement;
  return {
    x:
      frame.x +
      axisOffset(
        validAxis(placement?.x) ? placement.x : "after",
        frame.width,
        ROI_CARD_WIDTH,
      ),
    y:
      frame.y +
      axisOffset(
        validAxis(placement?.y) ? placement.y : "start",
        frame.height,
        height,
      ),
  };
};

export const snapRoiCard = (
  frame: ExcalidrawElement,
  x: number,
  y: number,
  height: number,
  zoom: number,
): RoiCardPlacement => {
  const tolerance = 12 / zoom;
  const reach = ROI_CARD_GAP + tolerance;
  // Only magnetize an axis while the other axis is still near the frame.
  if (
    x > frame.width + reach ||
    x + ROI_CARD_WIDTH < -reach ||
    y > frame.height + reach ||
    y + height < -reach
  ) {
    return { x, y };
  }
  const snapAxis = (
    offset: number,
    frameSize: number,
    cardSize: number,
  ): Axis => {
    let nearest: Axis = offset;
    let distance = tolerance;
    for (const anchor of anchors) {
      const target = axisOffset(anchor, frameSize, cardSize);
      let delta = Math.abs(offset - target);
      if (
        (anchor === "before" && offset >= target && offset <= -cardSize) ||
        (anchor === "after" && offset <= target && offset >= frameSize)
      ) {
        delta = 0;
      }
      if (delta <= distance) {
        nearest = anchor;
        distance = delta;
      }
    }
    return nearest;
  };
  return {
    x: snapAxis(x, frame.width, ROI_CARD_WIDTH),
    y: snapAxis(y, frame.height, height),
  };
};
