import React from "react";

import { getFeatureFlag, KEYS, setFeatureFlag } from "@excalidraw/common";

import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { Keyboard } from "./helpers/ui";
import { fireEvent, renderApp, waitFor } from "./test-utils";

describe("shortcuts", () => {
  it("Clear canvas shortcut should display confirm dialog", async () => {
    await renderApp(
      <Excalidraw
        initialData={{ elements: [API.createElement({ type: "rectangle" })] }}
        handleKeyboardGlobally
      />,
    );

    expect(window.h.elements.length).toBe(1);

    Keyboard.withModifierKeys({ ctrl: true }, () => {
      Keyboard.keyDown(KEYS.DELETE);
    });
    const confirmDialog = document.querySelector(".confirm-dialog")!;
    expect(confirmDialog).not.toBe(null);

    fireEvent.click(confirmDialog.querySelector('[aria-label="Confirm"]')!);

    await waitFor(() => {
      expect(window.h.elements[0].isDeleted).toBe(true);
    });
  });
});

describe("ROI keyboard shortcuts", () => {
  let originalFlag: boolean;
  beforeEach(async () => {
    originalFlag = getFeatureFlag("BPD_FEATURES");
    setFeatureFlag("BPD_FEATURES", true);
    await renderApp(<Excalidraw handleKeyboardGlobally />);
  });
  afterEach(() => setFeatureFlag("BPD_FEATURES", originalFlag));

  it("toggles only an editable selected frame and ignores key repeat", () => {
    const frame = API.createElement({ type: "frame" });
    API.setElements([frame]);
    API.setSelectedElements([frame]);
    Keyboard.keyPress("r");
    expect(window.h.elements[0].customData?.roiEnabled).toBe(true);
    fireEvent.keyDown(document, { key: "r", repeat: true });
    expect(window.h.elements[0].customData?.roiEnabled).toBe(true);
    Keyboard.keyPress("r");
    expect(window.h.elements[0].customData?.roiEnabled).toBe(false);
    Keyboard.keyPress("2");
    expect(window.h.state.activeTool.type).toBe("rectangle");
  });

  it("focuses the requested field, saves only edited data, and discards a cancelled draft", () => {
    const node = API.createElement({ type: "rectangle" });
    API.setElements([node]);
    API.setSelectedElements([node]);
    const active = () => document.activeElement as HTMLInputElement;
    Keyboard.withModifierKeys({ shift: true }, () => Keyboard.keyPress("M"));
    expect(active().name).toBe("timeSaving");
    fireEvent.change(active(), { target: { value: "-25" } });
    Keyboard.keyPress("Enter", active());
    expect(window.h.elements[0].customData).toEqual({ roiTimeSaving: -25 });
    Keyboard.keyPress("m");
    expect(active().name).toBe("minutes");
    fireEvent.change(active(), { target: { value: "30" } });
    Keyboard.keyPress("Escape", active());
    expect(window.h.elements[0].customData).toEqual({ roiTimeSaving: -25 });
    Keyboard.withModifierKeys({ shift: true }, () => Keyboard.keyPress("M"));
    fireEvent.change(active(), { target: { value: "" } });
    Keyboard.keyPress("Enter", active());
    expect(window.h.elements[0].customData?.roiTimeSaving).toBeNull();
    expect(window.h.state.selectedElementIds[node.id]).toBe(true);
  });
});
