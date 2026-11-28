import { vi } from "vitest";

import { getDrawingByPath } from "./index";

afterEach(() => vi.restoreAllMocks());

it.each([
  ["/team-nord/onboarding/", "/api/v2/drawings/by-slug/onboarding/team-nord"],
  ["/onboarding", "/api/v2/drawings/by-slug/onboarding"],
  ["/~e697a5/onboarding", "/api/v2/drawings/by-slug/onboarding/~e697a5"],
  ["/%C3%9Cbergabe", "/api/v2/drawings/by-slug/ubergabe"],
])("looks up %s through the backend", async (path, endpoint) => {
  const result = { id: "saved-flow", path: "/team-nord/onboarding" };
  const fetch = vi
    .spyOn(window, "fetch")
    .mockResolvedValue(new Response(JSON.stringify(result)));

  await expect(getDrawingByPath(path)).resolves.toEqual(result);
  expect(new URL(fetch.mock.calls[0][0].toString()).pathname).toBe(endpoint);
});

it("does not retry a missing scoped drawing in other projects", async () => {
  const fetch = vi
    .spyOn(window, "fetch")
    .mockResolvedValue(new Response(null, { status: 404 }));

  await expect(
    getDrawingByPath("/wrong-project/onboarding"),
  ).resolves.toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
});
