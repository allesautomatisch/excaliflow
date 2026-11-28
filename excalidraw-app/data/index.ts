import { compressData } from "@excalidraw/excalidraw/data/encode";
import { generateEncryptionKey } from "@excalidraw/excalidraw/data/encryption";
import { serializeAsJSON } from "@excalidraw/excalidraw/data/json";
import {
  isInitializedImageElement,
  isInvisiblySmallElement,
} from "@excalidraw/element";
import { t } from "@excalidraw/excalidraw/i18n";
import { bytesToHexString } from "@excalidraw/common";

import type { UserIdleState } from "@excalidraw/common";
import type { ImportedDataState } from "@excalidraw/excalidraw/data/types";
import type { SceneBounds } from "@excalidraw/element";
import type {
  ExcalidrawElement,
  FileId,
  OrderedExcalidrawElement,
} from "@excalidraw/element/types";
import type {
  AppState,
  BinaryFileData,
  BinaryFiles,
  SocketId,
} from "@excalidraw/excalidraw/types";
import type { MakeBrand } from "@excalidraw/common/utility-types";

import {
  DELETED_ELEMENT_TIMEOUT,
  DRAWING_FILE_UPLOAD_MAX_BYTES,
  ROOM_ID_BYTES,
} from "../app_constants";

import {
  loadFilesFromBackend as loadFilesFromBackendStorage,
  saveFilesToBackend,
} from "./backendFiles";
import { encodeFilesForUpload } from "./FileManager";
import { decodeBackendDrawing } from "./backendScene";

import type { WS_SUBTYPES } from "../app_constants";

export type SyncableExcalidrawElement = OrderedExcalidrawElement &
  MakeBrand<"SyncableExcalidrawElement">;

export const isSyncableElement = (
  element: OrderedExcalidrawElement,
): element is SyncableExcalidrawElement => {
  if (element.isDeleted) {
    if (element.updated > Date.now() - DELETED_ELEMENT_TIMEOUT) {
      return true;
    }
    return false;
  }
  return !isInvisiblySmallElement(element);
};

export const getSyncableElements = (
  elements: readonly OrderedExcalidrawElement[],
) =>
  elements.filter((element) =>
    isSyncableElement(element),
  ) as SyncableExcalidrawElement[];

const BACKEND_V2_GET = "/api/v2/";
const BACKEND_V2_POST = "/api/v2/post";
const BACKEND_V2_ENCRYPTION_KEY =
  import.meta.env.VITE_APP_BACKEND_V2_ENCRYPTION_KEY?.trim() || "";

const getBackendV2Url = (path = "") => {
  const endpoint = new URL(BACKEND_V2_GET, window.location.href);

  if (path) {
    endpoint.pathname = `${endpoint.pathname.replace(
      /\/+$/,
      "",
    )}/${path.replace(/^\/+/, "")}`;
  }

  return endpoint;
};

export const loadFilesFromBackend = async (
  drawingId: string,
  decryptionKey: string,
  fileIds: readonly FileId[],
) =>
  loadFilesFromBackendStorage({
    backendUrl: BACKEND_V2_GET,
    drawingId,
    decryptionKey,
    fileIds,
  });

const generateRoomId = async () => {
  const buffer = new Uint8Array(ROOM_ID_BYTES);
  window.crypto.getRandomValues(buffer);
  return bytesToHexString(buffer);
};

const resolveBackendEncryptionKey = async () => {
  if (BACKEND_V2_ENCRYPTION_KEY) {
    return BACKEND_V2_ENCRYPTION_KEY;
  }
  return generateEncryptionKey("string");
};

export type EncryptedData = {
  data: ArrayBuffer;
  iv: Uint8Array;
};

export type SocketUpdateDataSource = {
  INVALID_RESPONSE: {
    type: WS_SUBTYPES.INVALID_RESPONSE;
  };
  SCENE_INIT: {
    type: WS_SUBTYPES.INIT;
    payload: {
      elements: readonly OrderedExcalidrawElement[];
    };
  };
  SCENE_UPDATE: {
    type: WS_SUBTYPES.UPDATE;
    payload: {
      elements: readonly OrderedExcalidrawElement[];
    };
  };
  MOUSE_LOCATION: {
    type: WS_SUBTYPES.MOUSE_LOCATION;
    payload: {
      socketId: SocketId;
      pointer: { x: number; y: number; tool: "pointer" | "laser" };
      button: "down" | "up";
      selectedElementIds: AppState["selectedElementIds"];
      username: string;
    };
  };
  USER_VISIBLE_SCENE_BOUNDS: {
    type: WS_SUBTYPES.USER_VISIBLE_SCENE_BOUNDS;
    payload: {
      socketId: SocketId;
      username: string;
      sceneBounds: SceneBounds;
    };
  };
  IDLE_STATUS: {
    type: WS_SUBTYPES.IDLE_STATUS;
    payload: {
      socketId: SocketId;
      userState: UserIdleState;
      username: string;
    };
  };
};

export type SocketUpdateDataIncoming =
  SocketUpdateDataSource[keyof SocketUpdateDataSource];

export type SocketUpdateData =
  SocketUpdateDataSource[keyof SocketUpdateDataSource] & {
    _brand: "socketUpdateData";
  };

const RE_COLLAB_LINK = /^#room=([a-zA-Z0-9_-]+),([a-zA-Z0-9_-]+)$/;

export const isCollaborationLink = (link: string) => {
  const hash = new URL(link).hash;
  return RE_COLLAB_LINK.test(hash);
};

export const getCollaborationLinkData = (link: string) => {
  const hash = new URL(link).hash;
  const match = hash.match(RE_COLLAB_LINK);
  if (match && match[2].length !== 22) {
    window.alert(t("alerts.invalidEncryptionKey"));
    return null;
  }
  return match ? { roomId: match[1], roomKey: match[2] } : null;
};

export const generateCollaborationLinkData = async () => {
  const roomId = await generateRoomId();
  const roomKey = await generateEncryptionKey();

  if (!roomKey) {
    throw new Error("Couldn't generate room key");
  }

  return { roomId, roomKey };
};

export const getCollaborationLink = (data: {
  roomId: string;
  roomKey: string;
}) => {
  return `${window.location.origin}${window.location.pathname}#room=${data.roomId},${data.roomKey}`;
};

export const importFromBackend = async (
  id: string,
  decryptionKey: string,
): Promise<ImportedDataState> => {
  try {
    const response = await fetch(`${BACKEND_V2_GET}${id}`);

    if (!response.ok) {
      window.alert(t("alerts.importBackendFailed"));
      return {};
    }
    const buffer = await response.arrayBuffer();

    return await decodeBackendDrawing(buffer, decryptionKey);
  } catch (error: any) {
    window.alert(t("alerts.importBackendFailed"));
    console.error(error);
    return {};
  }
};

export type BackendDrawingListItem = {
  id: string;
  name: string | null;
  size_bytes: number;
  project_id?: string | number | null;
  project_name?: string | null;
  path?: string | null;
  created_at: string;
  updated_at: string;
  encryption_key?: string;
};

export type BackendProjectListItem = {
  id: string;
  name: string;
  company_name?: string | null;
};

const toDrawingSlug = (name: string) => {
  return name
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "");
};

type ListDrawingsParams = {
  q?: string;
  ownerId?: string;
  projectId?: string | null;
  cursor?: string;
  page?: string;
  perPage?: number;
  includeEncryptionKey?: boolean;
};

type ListDrawingsResponse = {
  items: BackendDrawingListItem[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    has_more_pages: boolean;
    next_cursor: string | null;
  };
};

const listDrawingsPageFromBackend = async (
  params: ListDrawingsParams = {},
): Promise<ListDrawingsResponse> => {
  const endpoint = getBackendV2Url();

  if (params.q) {
    endpoint.searchParams.set("q", params.q);
  }

  if (params.ownerId) {
    endpoint.searchParams.set("owner_id", params.ownerId);
  }

  if (params.projectId !== undefined) {
    endpoint.searchParams.set("project_id", params.projectId ?? "");
  }

  if (params.cursor) {
    endpoint.searchParams.set("cursor", params.cursor);
  }

  if (params.page) {
    endpoint.searchParams.set("page", params.page);
  }

  if (typeof params.perPage === "number") {
    endpoint.searchParams.set("per_page", String(params.perPage));
  }

  if (params.includeEncryptionKey) {
    endpoint.searchParams.set("include_encryption_key", "true");
  }

  const response = await fetch(endpoint.toString(), {
    headers: {
      Accept: "application/json",
    },
  });
  const rawBody = await response.text();

  if (!response.ok) {
    const snippet = rawBody
      ? rawBody.slice(0, 180).replace(/\s+/g, " ").trim()
      : "";

    throw new Error(
      `${t("alerts.importBackendFailed")} (HTTP ${
        response.status
      }) - ${snippet}`,
    );
  }

  let body: unknown;

  try {
    body = rawBody ? JSON.parse(rawBody) : null;
  } catch (error) {
    const snippet = rawBody
      ? rawBody.slice(0, 180).replace(/\s+/g, " ").trim()
      : "";

    throw new Error(
      `${t("alerts.importBackendFailed")} (Invalid JSON response) - ${snippet}`,
    );
  }

  const parsedBody = body as Partial<ListDrawingsResponse> | null | undefined;

  if (!parsedBody?.items || !Array.isArray(parsedBody.items)) {
    return {
      items: [],
      meta: {
        page: 1,
        per_page: params.perPage || 0,
        total: 0,
        has_more_pages: false,
        next_cursor: null,
      },
    };
  }

  return parsedBody as ListDrawingsResponse;
};

type ListProjectsResponse = {
  items?: Array<{
    id?: string | number | null;
    name?: string | null;
    company_name?: string | null;
  }>;
};

export const listProjectsFromBackend = async (): Promise<
  BackendProjectListItem[]
> => {
  const response = await fetch(getBackendV2Url("projects").toString(), {
    headers: {
      Accept: "application/json",
    },
  });
  const rawBody = await response.text();

  if (!response.ok) {
    const snippet = rawBody
      ? rawBody.slice(0, 180).replace(/\s+/g, " ").trim()
      : "";

    throw new Error(
      `${t("alerts.importBackendFailed")} (HTTP ${
        response.status
      }) - ${snippet}`,
    );
  }

  let body: unknown;

  try {
    body = rawBody ? JSON.parse(rawBody) : null;
  } catch (error) {
    const snippet = rawBody
      ? rawBody.slice(0, 180).replace(/\s+/g, " ").trim()
      : "";

    throw new Error(
      `${t("alerts.importBackendFailed")} (Invalid JSON response) - ${snippet}`,
    );
  }

  const parsedBody = body as ListProjectsResponse | null | undefined;

  if (!Array.isArray(parsedBody?.items)) {
    return [];
  }

  return parsedBody.items.flatMap((project) => {
    const id =
      typeof project.id === "number" || typeof project.id === "string"
        ? String(project.id)
        : "";
    const name = project.name?.trim();

    if (!id || !name) {
      return [];
    }

    return [
      {
        id,
        name,
        company_name: project.company_name ?? null,
      },
    ];
  });
};

export const listDrawingsFromBackend = async ({
  perPage = 100,
  ...params
}: ListDrawingsParams = {}): Promise<BackendDrawingListItem[]> => {
  const drawings: BackendDrawingListItem[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | undefined = params.cursor;

  while (true) {
    const payload = await listDrawingsPageFromBackend({
      ...params,
      cursor,
      perPage,
    });

    drawings.push(...payload.items);

    if (!payload.meta?.has_more_pages || !payload.meta?.next_cursor) {
      break;
    }

    if (seenCursors.has(payload.meta.next_cursor)) {
      break;
    }
    seenCursors.add(payload.meta.next_cursor);
    cursor = payload.meta.next_cursor;
  }

  return drawings;
};

export const getDrawingByPath = async (
  pathname: string,
): Promise<BackendDrawingListItem | null> => {
  const segments = pathname.replace(/^\/|\/+$/g, "").split("/");
  if (segments.length > 2 || segments.some((segment) => !segment)) {
    return null;
  }

  let slugs: string[];
  try {
    slugs = segments.map(decodeURIComponent);
  } catch {
    return null;
  }

  const [drawing, project] = slugs.reverse();
  const drawingSlug = toDrawingSlug(drawing);
  const projectSlug =
    project &&
    (/^~[0-9a-f]*$/.test(project) ? project : toDrawingSlug(project));
  if (!drawingSlug || (project !== undefined && !projectSlug)) {
    return null;
  }

  const response = await fetch(
    getBackendV2Url(
      `drawings/by-slug/${drawingSlug}${projectSlug ? `/${projectSlug}` : ""}`,
    ).toString(),
    { headers: { Accept: "application/json" } },
  );
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(
      `${t("alerts.importBackendFailed")} (HTTP ${response.status})`,
    );
  }
  return response.json();
};

type ExportToBackendResult =
  | { url: null; errorMessage: string }
  | { url: string; errorMessage: null };

type SaveToBackendResult = {
  id: string | null;
  encryptionKey: string | null;
  errorMessage: string | null;
  path?: string | null;
};

const persistDrawingToBackend = async ({
  payload,
  encryptionKey,
  drawingName,
  projectId,
  persistEncryptionKey,
}: {
  payload: Uint8Array;
  encryptionKey: string;
  drawingName?: string | null;
  projectId?: string | null;
  persistEncryptionKey?: boolean;
}) => {
  const endpoint = new URL(BACKEND_V2_POST, window.location.href);

  const trimmedName = drawingName?.trim();
  if (trimmedName) {
    endpoint.searchParams.set("name", trimmedName);
  }

  if (projectId) {
    endpoint.searchParams.set("project_id", projectId);
  }

  const requestBody = new ArrayBuffer(payload.byteLength);
  new Uint8Array(requestBody).set(payload);

  const response = await fetch(endpoint.toString(), {
    method: "POST",
    headers: persistEncryptionKey ? { "X-Drawing-Key": encryptionKey } : {},
    body: requestBody,
  });

  const rawBody = await response.text();
  let json: Record<string, unknown> = {};
  if (rawBody) {
    try {
      json = JSON.parse(rawBody) as Record<string, unknown>;
    } catch (error) {
      json = {};
    }
  }

  const id = typeof json.id === "string" ? json.id : undefined;
  const errorClass =
    typeof json.error_class === "string" ? json.error_class : undefined;
  const message = typeof json.message === "string" ? json.message : undefined;

  return {
    ok: response.ok,
    status: response.status,
    id,
    path: typeof json.path === "string" ? json.path : null,
    errorClass,
    message,
  };
};

export const saveToBackend = async (
  elements: readonly ExcalidrawElement[],
  appState: Partial<AppState>,
  files: BinaryFiles,
  opts?: {
    drawingName?: string | null;
    projectId?: string | null;
    encryptionKey?: string;
    persistEncryptionKey?: boolean;
    invalidateImageCache?: boolean;
  },
): Promise<SaveToBackendResult> => {
  const encryptionKey =
    opts?.encryptionKey ?? (await resolveBackendEncryptionKey());

  const scene = JSON.parse(
    serializeAsJSON(elements, appState, files, "database"),
  );
  // These preferences normally live only in the browser. Named backend saves
  // also retain them so lazy server exports match the image dialog.
  if (opts?.persistEncryptionKey) {
    Object.assign(scene.appState, {
      exportBackground: appState.exportBackground,
      exportWithDarkMode: appState.exportWithDarkMode,
      exportEmbedScene: appState.exportEmbedScene,
      exportScale: appState.exportScale,
    });
  }
  const payload = await compressData(
    new TextEncoder().encode(JSON.stringify(scene)),
    { encryptionKey },
  );

  try {
    const filesMap = new Map<FileId, BinaryFileData>();
    for (const element of elements) {
      if (isInitializedImageElement(element) && files[element.fileId]) {
        filesMap.set(element.fileId, files[element.fileId]);
      }
    }

    const filesToUpload = await encodeFilesForUpload({
      files: filesMap,
      encryptionKey,
      maxBytes: DRAWING_FILE_UPLOAD_MAX_BYTES,
    });

    const { ok, status, id, path, errorClass, message } =
      await persistDrawingToBackend({
        payload,
        encryptionKey,
        drawingName: opts?.drawingName,
        projectId: opts?.projectId,
        persistEncryptionKey: opts?.persistEncryptionKey,
      });

    if (id) {
      if (filesToUpload.length > 0) {
        await saveFilesToBackend({
          backendUrl: BACKEND_V2_GET,
          drawingId: id,
          files: filesToUpload,
        });
      }

      if (opts?.invalidateImageCache) {
        // Complete only the Save to Flow backend action, after every image has
        // uploaded. Other saves and manual server exports never evict images.
        const endpoint = getBackendV2Url();
        endpoint.pathname = `${endpoint.pathname.replace(
          /\/+$/,
          "",
        )}/drawings/${encodeURIComponent(id)}/image-cache`;
        const revision = bytesToHexString(
          new Uint8Array(await crypto.subtle.digest("SHA-256", payload)),
        );
        const response = await fetch(endpoint, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ revision }),
        });
        if (!response.ok) {
          throw new Error(
            `Flow image cache update failed (HTTP ${response.status})`,
          );
        }
      }

      return { id, path, encryptionKey, errorMessage: null };
    }

    if (errorClass === "RequestTooLargeError") {
      return {
        id: null,
        encryptionKey: null,
        errorMessage: t("alerts.couldNotCreateShareableLinkTooBig"),
      };
    }

    if (!ok) {
      return {
        id: null,
        encryptionKey: null,
        errorMessage:
          message ??
          `${t("alerts.couldNotCreateShareableLink")} (HTTP ${status})`,
      };
    }

    return {
      id: null,
      encryptionKey: null,
      errorMessage: message ?? t("alerts.couldNotCreateShareableLink"),
    };
  } catch (error: any) {
    console.error(error);

    return {
      id: null,
      encryptionKey: null,
      errorMessage: t("alerts.couldNotCreateShareableLink"),
    };
  }
};

export const exportToBackend = async (
  elements: readonly ExcalidrawElement[],
  appState: Partial<AppState>,
  files: BinaryFiles,
): Promise<ExportToBackendResult> => {
  const { id, encryptionKey, errorMessage } = await saveToBackend(
    elements,
    appState,
    files,
    { persistEncryptionKey: false },
  );

  if (errorMessage) {
    return { url: null, errorMessage };
  }

  if (!id || !encryptionKey) {
    return { url: null, errorMessage: t("alerts.couldNotCreateShareableLink") };
  }

  const url = new URL(window.location.href);
  // We need to store the key (and less importantly the id) as hash instead
  // of queryParam in order to never send it to the server
  url.hash = `json=${id},${encryptionKey}`;

  return { url: url.toString(), errorMessage: null };
};
