import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { render } from "@excalidraw/excalidraw/tests/test-utils";
import { vi } from "vitest";

import ExcalidrawApp from "../App";
import {
  getDrawingByPath,
  importFromBackend,
  listDrawingsFromBackend,
  listProjectsFromBackend,
} from "../data";

vi.mock("../data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../data")>()),
  getDrawingByPath: vi.fn(),
  importFromBackend: vi.fn(),
  listDrawingsFromBackend: vi.fn(),
  listProjectsFromBackend: vi.fn(),
}));

const drawing = {
  id: "north-drawing",
  name: "Onboarding",
  project_id: "north",
  project_name: "Alles Automatisch",
  path: "/alles-automatisch/onboarding",
  size_bytes: 1,
  created_at: "2026-11-28T10:15:00Z",
  updated_at: "2026-11-28T10:15:00Z",
  encryption_key: "abcdefghijklmnopqrstuv",
};

beforeEach(() => {
  vi.mocked(getDrawingByPath).mockResolvedValue(drawing);
  vi.mocked(importFromBackend).mockResolvedValue({
    elements: [],
    appState: {},
  });
  vi.mocked(listDrawingsFromBackend).mockResolvedValue([drawing]);
  vi.mocked(listProjectsFromBackend).mockResolvedValue([
    { id: "north", name: "Alles Automatisch" },
  ]);
});

afterEach(() => {
  window.history.replaceState({}, "", "/");
  vi.clearAllMocks();
});

it("updates the address bar after opening a legacy link to a project drawing", async () => {
  window.history.replaceState({}, "", "/onboarding?view=public");
  await render(<ExcalidrawApp />);

  await waitFor(() =>
    expect(window.location.pathname).toBe("/alles-automatisch/onboarding"),
  );
  expect(window.location.search).toBe("?view=public");
  expect(getDrawingByPath).toHaveBeenCalledWith("/onboarding");
  expect(importFromBackend).toHaveBeenCalledWith(
    "north-drawing",
    drawing.encryption_key,
  );
});

it("replaces the old share source when loading a project drawing from the dialog", async () => {
  window.history.replaceState(
    {},
    "",
    "/#json=shared-drawing,abcdefghijklmnopqrstuv",
  );
  await render(<ExcalidrawApp />);

  await waitFor(() =>
    expect(importFromBackend).toHaveBeenCalledWith(
      "shared-drawing",
      drawing.encryption_key,
    ),
  );
  fireEvent.click(screen.getByTestId("main-menu-trigger"));
  fireEvent.click(await screen.findByTestId("load-dialog-button"));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(
    await within(dialog).findByRole("button", { name: /Onboarding/ }),
  );
  fireEvent.click(within(dialog).getByRole("button", { name: /^Load$/i }));

  await waitFor(() =>
    expect(window.location.pathname).toBe("/alles-automatisch/onboarding"),
  );
  expect(window.location.hash).toBe("");
  expect(importFromBackend).toHaveBeenLastCalledWith(
    "north-drawing",
    drawing.encryption_key,
  );
});
