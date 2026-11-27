import {
  calculateFrameRoi,
  getRoiSettings,
} from "@excalidraw/element/flowchartRoi";

import type { ExcalidrawElement } from "@excalidraw/element/types";

export * from "@excalidraw/element/flowchartRoi";

export const getRoiCards = (
  candidates: readonly ExcalidrawElement[],
  elements: readonly ExcalidrawElement[],
) => {
  const frames = candidates.filter(
    (f) =>
      !f.isDeleted && f.type === "frame" && f.customData?.roiEnabled === true,
  );
  if (!frames.length) {
    return [];
  }
  const children = new Map(
    frames.map((f) => [f.id, [] as ExcalidrawElement[]]),
  );
  for (const element of elements) {
    if (element.frameId) {
      children.get(element.frameId)?.push(element);
    }
  }
  return frames.map((frame) => {
    const settings = getRoiSettings(frame);
    return {
      frame,
      settings,
      totals: calculateFrameRoi(children.get(frame.id)!, settings),
    };
  });
};

export const ROI_CARD_WIDTH = 384;
export const ROI_CARD_GAP = 12;
