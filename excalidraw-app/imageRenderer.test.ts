import { vi } from "vitest";

import {
  convertToExcalidrawElements,
  exportProcessDiagramToMarkdown,
} from "@excalidraw/element";
import { exportImageBlob } from "@excalidraw/excalidraw/data";
import { restoreElements } from "@excalidraw/excalidraw/data/restore";

import {
  defaultLang,
  getLanguage,
  setLanguage,
} from "@excalidraw/excalidraw/i18n";

import type { ExcalidrawElement } from "@excalidraw/element/types";

import { decodeBackendDrawing } from "./data/backendScene";
import { renderFlowImage } from "./imageRenderer";

vi.mock("./data/backendScene", () => ({ decodeBackendDrawing: vi.fn() }));
vi.mock("@excalidraw/excalidraw/data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@excalidraw/excalidraw/data")>()),
  exportImageBlob: vi.fn(),
}));

test("saved Markdown matches the clipboard exporter, preserves UTF-8 and needs no image assets", async () => {
  const elements = restoreElements(
    [
      {
        id: "step",
        type: "rectangle",
        x: 0,
        y: 0,
        width: 120,
        height: 120,
        boundElements: [{ id: "label", type: "text" }],
      },
      {
        id: "label",
        type: "text",
        containerId: "step",
        x: 10,
        y: 10,
        width: 100,
        height: 25,
        text: "Prüfung starten",
        fontSize: 16,
        fontFamily: 8,
      },
      {
        id: "missing-image",
        type: "image",
        x: 200,
        y: 0,
        width: 40,
        height: 40,
        fileId: "unavailable",
        status: "saved",
        scale: [1, 1],
      },
    ] as unknown as ExcalidrawElement[],
    null,
  );
  vi.mocked(decodeBackendDrawing).mockResolvedValue({
    elements,
    appState: { name: "Outdated scene title" },
  });
  const encoded = await renderFlowImage({
    payload: btoa("encrypted snapshot"),
    encryptionKey: "key",
    files: {},
    format: "md",
    name: "Größe & Prüfung",
  });
  const markdown = Buffer.from(encoded, "base64").toString("utf8");
  expect(markdown).toBe(
    exportProcessDiagramToMarkdown({
      elements,
      processName: "Größe & Prüfung",
    }),
  );
  expect(markdown).toContain("# Prozess: Größe & Prüfung");
  expect(markdown).toContain("- Prüfung starten");
  expect(exportImageBlob).not.toHaveBeenCalled();
});

test("a saved ROI SVG renders German step counts and currency in standalone XML", async () => {
  const steps = ["a", "b", "c", "d"];
  const elements = convertToExcalidrawElements(
    [
      ...steps.map((id, i) => ({
        type: "rectangle" as const,
        id,
        x: 100 * i,
        y: 0,
      })),
      {
        type: "frame",
        children: steps,
        customData: { roiEnabled: true, roiSettings: { investment: 1234 } },
      },
    ],
    { regenerateIds: false },
  );
  vi.mocked(decodeBackendDrawing).mockResolvedValue({ elements });
  const actual = await vi.importActual<
    typeof import("@excalidraw/excalidraw/data")
  >("@excalidraw/excalidraw/data");
  vi.mocked(exportImageBlob).mockImplementationOnce(actual.exportImageBlob);
  const previous = getLanguage();
  try {
    await setLanguage(defaultLang);
    const bytes = await renderFlowImage({
      format: "svg",
      files: {},
      payload: btoa("snapshot"),
      encryptionKey: "key",
    });
    const xml = new DOMParser().parseFromString(
      Buffer.from(bytes, "base64").toString("utf8"),
      "image/svg+xml",
    );
    expect(xml.querySelector("parsererror")).toBeNull();
    const chart = xml.querySelector("g[aria-label]")?.textContent;
    expect(chart).toContain("Kosten über 12 Monate");
    expect(chart).toContain("4 Schritte");
    expect(chart).toMatch(/Mit Automation 1\.234\s€/);
  } finally {
    await setLanguage(previous);
  }
});
