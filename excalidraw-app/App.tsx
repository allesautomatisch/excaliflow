import {
  Excalidraw,
  DefaultSidebar,
  TTDDialogTrigger,
  CaptureUpdateAction,
  reconcileElements,
} from "@excalidraw/excalidraw";
import { trackEvent } from "@excalidraw/excalidraw/analytics";
import { getDefaultAppState } from "@excalidraw/excalidraw/appState";
import {
  CommandPalette,
  DEFAULT_CATEGORIES,
} from "@excalidraw/excalidraw/components/CommandPalette/CommandPalette";
import { Card } from "@excalidraw/excalidraw/components/Card";
import { ErrorDialog } from "@excalidraw/excalidraw/components/ErrorDialog";
import { OverwriteConfirmDialog } from "@excalidraw/excalidraw/components/OverwriteConfirm/OverwriteConfirm";
import { openConfirmModal } from "@excalidraw/excalidraw/components/OverwriteConfirm/OverwriteConfirmState";
import { ShareableLinkDialog } from "@excalidraw/excalidraw/components/ShareableLinkDialog";
import { ToolButton } from "@excalidraw/excalidraw/components/ToolButton";
import Trans from "@excalidraw/excalidraw/components/Trans";
import {
  APP_NAME,
  ARROW_TYPE,
  EVENT,
  FONT_FAMILY,
  FONT_SIZES,
  ROUGHNESS,
  STROKE_WIDTH,
  THEME,
  VERSION_TIMEOUT,
  debounce,
  getVersion,
  getFrame,
  isTestEnv,
  preventUnload,
  resolvablePromise,
  isRunningInIframe,
  isDevEnv,
  setFeatureFlag,
  randomId,
} from "@excalidraw/common";
import polyfill from "@excalidraw/excalidraw/polyfill";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadFromBlob } from "@excalidraw/excalidraw/data/blob";
import { useCallbackRefState } from "@excalidraw/excalidraw/hooks/useCallbackRefState";
import { t } from "@excalidraw/excalidraw/i18n";

import {
  GithubIcon,
  XBrandIcon,
  DiscordIcon,
  ExcalLogo,
  usersIcon,
  exportToPlus,
  share,
  youtubeIcon,
} from "@excalidraw/excalidraw/components/icons";
import {
  bumpElementVersions,
  restoreAppState,
  restoreElements,
} from "@excalidraw/excalidraw/data/restore";
import { getNormalizedZoom } from "@excalidraw/excalidraw/scene";
import {
  hashElementsVersion,
  isElementLink,
  isFlowchartNodeElement,
  isInitializedImageElement,
  newElementWith,
} from "@excalidraw/element";
import clsx from "clsx";
import {
  parseLibraryTokensFromUrl,
  useHandleLibrary,
} from "@excalidraw/excalidraw/data/library";

import type { RemoteExcalidrawElement } from "@excalidraw/excalidraw/data/reconcile";
import type { RestoredDataState } from "@excalidraw/excalidraw/data/restore";
import type {
  FileId,
  ExcalidrawElement,
  NonDeletedExcalidrawElement,
  OrderedExcalidrawElement,
} from "@excalidraw/element/types";
import type {
  AppState,
  ExcalidrawImperativeAPI,
  BinaryFiles,
  LoadDialogDrawing,
  ExcalidrawInitialDataState,
  UIAppState,
} from "@excalidraw/excalidraw/types";
import type { ResolutionType } from "@excalidraw/common/utility-types";
import type { ResolvablePromise } from "@excalidraw/common/utils";
import type { ImportedDataState } from "@excalidraw/excalidraw/data/types";

import { ServerExport } from "./components/ServerExport";

import { registerFlowTools } from "./webmcp/register";
import { createFlowController } from "./webmcp/controller";

import CustomStats from "./CustomStats";
import {
  Provider,
  useAtom,
  useAtomValue,
  useAtomWithInitialValue,
  appJotaiStore,
} from "./app-jotai";
import {
  FIREBASE_STORAGE_PREFIXES,
  isExcalidrawPlusSignedUser,
  STORAGE_KEYS,
  SYNC_BROWSER_TABS_TIMEOUT,
} from "./app_constants";
import Collab, {
  collabAPIAtom,
  isCollaboratingAtom,
  isOfflineAtom,
} from "./collab/Collab";
import { AppFooter } from "./components/AppFooter";
import { AppMainMenu } from "./components/AppMainMenu";
import { AppWelcomeScreen } from "./components/AppWelcomeScreen";
import { exportToExcalidrawPlus } from "./components/ExportToExcalidrawPlus";
import { TopErrorBoundary } from "./components/TopErrorBoundary";

import {
  exportToBackend,
  getCollaborationLinkData,
  importFromBackend,
  isCollaborationLink,
  getDrawingByPath,
  listDrawingsFromBackend,
  listProjectsFromBackend,
  loadFilesFromBackend,
  saveToBackend,
} from "./data";

import { updateStaleImageStatuses } from "./data/FileManager";
import {
  importFromLocalStorage,
  importUsernameFromLocalStorage,
} from "./data/localStorage";

import { loadFilesFromFirebase } from "./data/firebase";
import {
  LibraryIndexedDBAdapter,
  LibraryLocalStorageMigrationAdapter,
  LocalData,
  localStorageQuotaExceededAtom,
} from "./data/LocalData";
import { isBrowserStorageStateNewer } from "./data/tabSync";
import { ShareDialog, shareDialogStateAtom } from "./share/ShareDialog";
import { useHandleAppTheme } from "./useHandleAppTheme";
import { getPreferredLanguage } from "./app-language/language-detector";
import { useAppLangCode } from "./app-language/language-state";
import DebugCanvas, {
  debugRenderer,
  isVisualDebuggerEnabled,
  loadSavedDebugState,
} from "./components/DebugCanvas";
import { AIComponents } from "./components/AI";
import { ExcalidrawPlusIframeExport } from "./ExcalidrawPlusIframeExport";

import "./index.scss";

import { AppSidebar } from "./components/AppSidebar";

import type { CollabAPI } from "./collab/Collab";
import type { BackendDrawingListItem, BackendProjectListItem } from "./data";

const BPD_FEATURES_ENABLED = true;

const BPD_APP_DEFAULTS: Partial<AppState> = {
  currentItemStrokeWidth: STROKE_WIDTH.bold,
  currentItemRoughness: ROUGHNESS.architect,
  currentItemArrowType: ARROW_TYPE.elbow,
  currentItemEndArrowhead: "triangle",
  currentItemStartArrowhead: null,
  currentItemFontSize: FONT_SIZES.sm,
  currentItemFontFamily: FONT_FAMILY["Comic Shanns"],
};

const NO_BACKEND_PROJECT_VALUE = "__none__";

const getBackendProjectId = (projectId?: string | number | null) => {
  if (projectId === null || projectId === undefined) {
    return null;
  }

  const normalizedProjectId = String(projectId).trim();

  return normalizedProjectId || null;
};

type BackendSaveTarget = {
  name: string;
  projectId: string | null;
  encryptionKey: string;
};

const getBackendSaveTarget = (
  drawing?: Pick<
    BackendDrawingListItem,
    "name" | "project_id" | "encryption_key"
  > | null,
): BackendSaveTarget | undefined => {
  const name = drawing?.name?.trim();
  const encryptionKey = drawing?.encryption_key?.trim();
  if (name && encryptionKey) {
    return {
      name,
      projectId: getBackendProjectId(drawing?.project_id),
      encryptionKey,
    };
  }
};

if (BPD_FEATURES_ENABLED) {
  setFeatureFlag("BPD_FEATURES", true);
}

polyfill();

window.EXCALIDRAW_THROTTLE_RENDER = true;

declare global {
  interface BeforeInstallPromptEventChoiceResult {
    outcome: "accepted" | "dismissed";
  }

  interface BeforeInstallPromptEvent extends Event {
    prompt(): Promise<void>;
    userChoice: Promise<BeforeInstallPromptEventChoiceResult>;
  }

  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
  }
}

let pwaEvent: BeforeInstallPromptEvent | null = null;

const loadBackendFilesIntoScene = async ({
  excalidrawAPI,
  drawingId,
  encryptionKey,
  elements,
  legacyFirebasePrefix,
}: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  drawingId: string;
  encryptionKey: string;
  elements: readonly ExcalidrawElement[];
  legacyFirebasePrefix?: string;
}) => {
  const fileIds = elements.reduce((acc, element) => {
    if (isInitializedImageElement(element)) {
      acc.push(element.fileId);
    }
    return acc;
  }, [] as FileId[]);

  if (!fileIds.length) {
    return;
  }

  const backendFiles = await loadFilesFromBackend(
    drawingId,
    encryptionKey,
    fileIds,
  );

  if (legacyFirebasePrefix && backendFiles.erroredFiles.size) {
    const legacyFiles = await loadFilesFromFirebase(
      legacyFirebasePrefix,
      encryptionKey,
      [...backendFiles.erroredFiles.keys()],
    );
    backendFiles.loadedFiles.push(...legacyFiles.loadedFiles);
    backendFiles.erroredFiles = legacyFiles.erroredFiles;
  }

  excalidrawAPI.addFiles(backendFiles.loadedFiles);
  updateStaleImageStatuses({
    excalidrawAPI,
    erroredFiles: backendFiles.erroredFiles,
    elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
  });
};

// Adding a listener outside of the component as it may (?) need to be
// subscribed early to catch the event.
//
// Also note that it will fire only if certain heuristics are met (user has
// used the app for some time, etc.)
window.addEventListener(
  "beforeinstallprompt",
  (event: BeforeInstallPromptEvent) => {
    // prevent Chrome <= 67 from automatically showing the prompt
    event.preventDefault();
    // cache for later use
    pwaEvent = event;
  },
);

let isSelfEmbedding = false;

if (window.self !== window.top) {
  try {
    const parentUrl = new URL(document.referrer);
    const currentUrl = new URL(window.location.href);
    if (parentUrl.origin === currentUrl.origin) {
      isSelfEmbedding = true;
    }
  } catch (error) {
    // ignore
  }
}

const getPathnameDrawingPath = () => {
  const pathname = window.location.pathname.replace(/\/+$/, "");
  return pathname && pathname !== "/excalidraw-plus-export" ? pathname : null;
};

const updateBrowserRoute = (
  path: string | null,
  replaceDrawingSource = false,
) => {
  const currentUrl = new URL(window.location.href);
  currentUrl.pathname = path ?? "/";
  if (replaceDrawingSource) {
    currentUrl.searchParams.delete("id");
    if (/^#(?:json|url)=/.test(currentUrl.hash)) {
      currentUrl.hash = "";
    }
  }
  window.history.replaceState({}, APP_NAME, currentUrl);
};

const shareableLinkConfirmDialog = {
  title: t("overwriteConfirm.modal.shareableLink.title"),
  description: (
    <Trans
      i18nKey="overwriteConfirm.modal.shareableLink.description"
      bold={(text) => <strong>{text}</strong>}
      br={() => <br />}
    />
  ),
  actionLabel: t("overwriteConfirm.modal.shareableLink.button"),
  color: "danger",
} as const;

const initializeScene = async (opts: {
  collabAPI: CollabAPI | null;
  excalidrawAPI: ExcalidrawImperativeAPI;
}): Promise<
  {
    scene: ExcalidrawInitialDataState | null;
    backendDrawing?: BackendDrawingListItem | null;
  } & (
    | { isExternalScene: true; id: string; key: string }
    | { isExternalScene: false; id?: null; key?: null }
  )
> => {
  const searchParams = new URLSearchParams(window.location.search);
  const id = searchParams.get("id");
  const jsonBackendMatch = window.location.hash.match(
    /^#json=([a-zA-Z0-9_-]+),([a-zA-Z0-9_-]+)$/,
  );
  const isShareLinkLoad = Boolean(jsonBackendMatch);
  const externalUrlMatch = window.location.hash.match(/^#url=(.*)$/);
  const drawingPath = getPathnameDrawingPath();
  let roomLinkData = getCollaborationLinkData(window.location.href);
  const hasUrlDrawingSource = Boolean(
    id || jsonBackendMatch || externalUrlMatch || roomLinkData || drawingPath,
  );
  const localDataState = hasUrlDrawingSource ? null : importFromLocalStorage();
  let drawingFromPath: BackendDrawingListItem | null = null;
  if (drawingPath && !roomLinkData && !jsonBackendMatch) {
    try {
      drawingFromPath = await getDrawingByPath(drawingPath);
      if (!drawingFromPath) {
        return {
          scene: { appState: { errorMessage: t("alerts.invalidSceneUrl") } },
          isExternalScene: false,
        };
      }
    } catch (error) {
      console.error(error);
      return {
        scene: { appState: { errorMessage: t("alerts.importBackendFailed") } },
        isExternalScene: false,
      };
    }
  }

  let scene: Omit<
    RestoredDataState,
    // we're not storing files in the scene database/localStorage, and instead
    // fetch them async from a different store
    "files"
  > & {
    scrollToContent?: boolean;
  } = {
    elements: restoreElements(localDataState?.elements, null, {
      repairBindings: true,
      deleteInvisibleElements: true,
    }),
    appState: restoreAppState(localDataState?.appState, null),
  };

  const isExternalScene = hasUrlDrawingSource;
  if (BPD_FEATURES_ENABLED && !localDataState?.appState && !isExternalScene) {
    scene = {
      ...scene,
      appState: {
        ...scene.appState,
        ...BPD_APP_DEFAULTS,
      },
    };
  }
  if (isExternalScene) {
    if (
      // don't prompt if scene is empty
      !scene.elements.length ||
      // don't prompt for collab scenes because we don't override local storage
      roomLinkData ||
      // otherwise, prompt whether user wants to override current scene
      (isShareLinkLoad && (await openConfirmModal(shareableLinkConfirmDialog)))
    ) {
      let importedAppState: ImportedDataState["appState"] | null | undefined;
      let importedElements: ImportedDataState["elements"] | null | undefined;

      if (jsonBackendMatch) {
        const imported = await importFromBackend(
          jsonBackendMatch[1],
          jsonBackendMatch[2],
        );
        importedAppState = imported.appState;
        importedElements = imported.elements;
      } else if (drawingFromPath) {
        if (!drawingFromPath.encryption_key) {
          return {
            scene: {
              appState: {
                errorMessage: t("alerts.importBackendFailed"),
              },
            },
            isExternalScene: false,
            id: null,
            key: null,
          };
        }

        const imported = await importFromBackend(
          drawingFromPath.id,
          drawingFromPath.encryption_key,
        );
        if (!imported.elements) {
          return {
            scene: {
              appState: { errorMessage: t("alerts.importBackendFailed") },
            },
            isExternalScene: false,
          };
        }
        importedAppState = imported.appState;
        importedElements = imported.elements;
      }

      if (importedElements !== undefined && importedAppState !== undefined) {
        const restoredAppState = restoreAppState(
          importedAppState,
          localDataState?.appState,
        );

        if (drawingFromPath?.name) {
          restoredAppState.name = drawingFromPath.name;
        }

        scene = {
          elements: bumpElementVersions(
            restoreElements(importedElements, null, {
              repairBindings: true,
              deleteInvisibleElements: true,
            }),
            localDataState?.elements,
          ),
          appState: restoredAppState,
        };
      }
      scene.scrollToContent = true;
    } else {
      // https://github.com/excalidraw/excalidraw/issues/1919
      if (document.hidden) {
        return new Promise((resolve, reject) => {
          window.addEventListener(
            "focus",
            () => initializeScene(opts).then(resolve).catch(reject),
            {
              once: true,
            },
          );
        });
      }

      roomLinkData = null;
      window.history.replaceState({}, APP_NAME, window.location.origin);
    }
  } else if (externalUrlMatch) {
    window.history.replaceState({}, APP_NAME, window.location.origin);

    const url = externalUrlMatch[1];
    try {
      const request = await fetch(window.decodeURIComponent(url));
      const data = await loadFromBlob(await request.blob(), null, null);
      if (
        !scene.elements.length ||
        (await openConfirmModal(shareableLinkConfirmDialog))
      ) {
        return { scene: data, isExternalScene };
      }
    } catch (error: any) {
      return {
        scene: {
          appState: {
            errorMessage: t("alerts.invalidSceneUrl"),
          },
        },
        isExternalScene,
      };
    }
  }

  if (roomLinkData && opts.collabAPI) {
    const { excalidrawAPI } = opts;

    const scene = await opts.collabAPI.startCollaboration(roomLinkData);

    return {
      // when collaborating, the state may have already been updated at this
      // point (we may have received updates from other clients), so reconcile
      // elements and appState with existing state
      scene: {
        ...scene,
        appState: {
          ...restoreAppState(
            {
              ...scene?.appState,
              theme: localDataState?.appState?.theme || scene?.appState?.theme,
            },
            excalidrawAPI.getAppState(),
          ),
          // necessary if we're invoking from a hashchange handler which doesn't
          // go through App.initializeScene() that resets this flag
          isLoading: false,
        },
        elements: reconcileElements(
          scene?.elements || [],
          excalidrawAPI.getSceneElementsIncludingDeleted() as RemoteExcalidrawElement[],
          excalidrawAPI.getAppState(),
        ),
      },
      isExternalScene: true,
      id: roomLinkData.roomId,
      key: roomLinkData.roomKey,
    };
  } else if (scene) {
    return isExternalScene && jsonBackendMatch
      ? {
          scene,
          isExternalScene,
          id: jsonBackendMatch[1],
          key: jsonBackendMatch[2],
        }
      : { scene, isExternalScene: false, backendDrawing: drawingFromPath };
  }
  return { scene: null, isExternalScene: false };
};

const ExcalidrawWrapper = () => {
  const [errorMessage, setErrorMessage] = useState("");
  const isCollabDisabled = isRunningInIframe();

  const { editorTheme, appTheme, setAppTheme } = useHandleAppTheme();

  const [langCode, setLangCode] = useAppLangCode();

  // initial state
  // ---------------------------------------------------------------------------

  const initialStatePromiseRef = useRef<{
    promise: ResolvablePromise<ExcalidrawInitialDataState | null>;
  }>({ promise: null! });
  if (!initialStatePromiseRef.current.promise) {
    initialStatePromiseRef.current.promise =
      resolvablePromise<ExcalidrawInitialDataState | null>();
  }

  const debugCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    trackEvent("load", "frame", getFrame());
    // Delayed so that the app has a time to load the latest SW
    setTimeout(() => {
      trackEvent("load", "version", getVersion());
    }, VERSION_TIMEOUT);
  }, []);

  const [excalidrawAPI, excalidrawRefCallback] =
    useCallbackRefState<ExcalidrawImperativeAPI>();

  const webmcpDrawingRef = useRef<{
    session: string;
    backendId: string | null;
    loading: boolean;
    saveTarget?: BackendSaveTarget;
  }>({
    session: randomId(),
    backendId: null,
    loading: true,
  });
  useEffect(() => {
    if (!excalidrawAPI) {
      return;
    }
    return registerFlowTools(
      createFlowController(excalidrawAPI, () => webmcpDrawingRef.current),
    );
  }, [excalidrawAPI]);

  const updateWindowTitle = (name?: string | null) => {
    const drawingName = (name ?? "").trim();
    document.title = drawingName ? `${drawingName} | ${APP_NAME}` : APP_NAME;
  };

  const [, setShareDialogState] = useAtom(shareDialogStateAtom);
  const [collabAPI] = useAtom(collabAPIAtom);
  const [isCollaborating] = useAtomWithInitialValue(isCollaboratingAtom, () => {
    return isCollaborationLink(window.location.href);
  });

  const [backendProjects, setBackendProjects] = useState<
    BackendProjectListItem[]
  >([]);
  const [backendProjectsErrorMessage, setBackendProjectsErrorMessage] =
    useState("");
  // Undefined means no loaded flow. Null means a flow without a project.
  const [currentBackendProjectId, setCurrentBackendProjectId] = useState<
    string | null | undefined
  >();
  const [currentBackendProjectName, setCurrentBackendProjectName] = useState<
    string | null
  >(null);
  const [backendSaveProjectId, setBackendSaveProjectId] = useState<
    string | null
  >(null);

  const resolveBackendProjectName = useCallback(
    (projectId: string | null) => {
      if (!projectId) {
        return null;
      }

      return (
        backendProjects.find((project) => project.id === projectId)?.name ??
        null
      );
    },
    [backendProjects],
  );

  const currentProjectName = currentBackendProjectId
    ? resolveBackendProjectName(currentBackendProjectId) ??
      currentBackendProjectName ??
      `Projekt ${currentBackendProjectId}`
    : null;

  const setCurrentProjectFromDrawing = useCallback(
    (drawing: Pick<BackendDrawingListItem, "project_id" | "project_name">) => {
      const projectId = getBackendProjectId(drawing.project_id);
      const projectName = projectId
        ? drawing.project_name?.trim() || null
        : null;

      setCurrentBackendProjectId(projectId);
      setCurrentBackendProjectName(projectName);
      setBackendSaveProjectId(projectId);
    },
    [],
  );

  useEffect(() => {
    let isCancelled = false;

    const fetchProjects = async () => {
      try {
        const projects = await listProjectsFromBackend();
        if (!isCancelled) {
          setBackendProjects(projects);
          setBackendProjectsErrorMessage("");
        }
      } catch (error: any) {
        console.error("Failed to load backend projects", error);
        if (!isCancelled) {
          setBackendProjects([]);
          setBackendProjectsErrorMessage(
            error?.message || t("alerts.importBackendFailed"),
          );
        }
      }
    };

    fetchProjects();

    return () => {
      isCancelled = true;
    };
  }, []);

  useHandleLibrary({
    excalidrawAPI,
    adapter: LibraryIndexedDBAdapter,
    // TODO maybe remove this in several months (shipped: 24-03-11)
    migrationAdapter: LibraryLocalStorageMigrationAdapter,
  });

  const [, forceRefresh] = useState(false);

  useEffect(() => {
    if (isDevEnv()) {
      const debugState = loadSavedDebugState();

      if (debugState.enabled && !window.visualDebug) {
        window.visualDebug = {
          data: [],
        };
      } else {
        delete window.visualDebug;
      }
      forceRefresh((prev) => !prev);
    }
  }, [excalidrawAPI]);

  useEffect(() => {
    if (!excalidrawAPI) {
      return;
    }
    updateWindowTitle(excalidrawAPI.getAppState().name);
  }, [excalidrawAPI]);

  useEffect(() => {
    if (!excalidrawAPI || (!isCollabDisabled && !collabAPI)) {
      return;
    }

    const loadImages = (
      data: ResolutionType<typeof initializeScene>,
      isInitialLoad = false,
    ) => {
      if (!data.scene) {
        return;
      }
      if (collabAPI?.isCollaborating()) {
        if (data.scene.elements) {
          collabAPI
            .fetchImageFilesFromFirebase({
              elements: data.scene.elements,
              forceFetchFiles: true,
            })
            .then(({ loadedFiles, erroredFiles }) => {
              excalidrawAPI.addFiles(loadedFiles);
              updateStaleImageStatuses({
                excalidrawAPI,
                erroredFiles,
                elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
              });
            });
        }
      } else {
        const fileIds =
          data.scene.elements?.reduce((acc, element) => {
            if (isInitializedImageElement(element)) {
              return acc.concat(element.fileId);
            }
            return acc;
          }, [] as FileId[]) || [];

        const backendDrawingId = data.isExternalScene
          ? data.id
          : data.backendDrawing?.id;
        const backendEncryptionKey = data.isExternalScene
          ? data.key
          : data.backendDrawing?.encryption_key;

        if (backendDrawingId && backendEncryptionKey) {
          loadBackendFilesIntoScene({
            excalidrawAPI,
            drawingId: backendDrawingId,
            encryptionKey: backendEncryptionKey,
            elements: data.scene.elements || [],
            legacyFirebasePrefix: data.isExternalScene
              ? `${FIREBASE_STORAGE_PREFIXES.shareLinkFiles}/${data.id}`
              : undefined,
          });
        } else if (isInitialLoad) {
          if (fileIds.length) {
            LocalData.fileStorage
              .getFiles(fileIds)
              .then(({ loadedFiles, erroredFiles }) => {
                if (loadedFiles.length) {
                  excalidrawAPI.addFiles(loadedFiles);
                }
                updateStaleImageStatuses({
                  excalidrawAPI,
                  erroredFiles,
                  elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
                });
              });
          }
          // on fresh load, clear unused files from IDB (from previous
          // session)
          LocalData.fileStorage.clearObsoleteFiles({ currentFileIds: fileIds });
        }
      }
    };

    const initialWebmcpDrawing = webmcpDrawingRef.current;
    initializeScene({ collabAPI, excalidrawAPI }).then(async (data) => {
      if (webmcpDrawingRef.current !== initialWebmcpDrawing) {
        return;
      }
      webmcpDrawingRef.current = {
        session: randomId(),
        backendId: data.isExternalScene
          ? data.id ?? null
          : data.backendDrawing?.id ?? null,
        loading: false,
        saveTarget: getBackendSaveTarget(data.backendDrawing),
      };
      if (data.backendDrawing || data.isExternalScene) {
        setCurrentProjectFromDrawing(data.backendDrawing ?? {});
      }
      if (data.backendDrawing?.path) {
        updateBrowserRoute(data.backendDrawing.path);
      }
      loadImages(data, /* isInitialLoad */ true);
      initialStatePromiseRef.current.promise.resolve(data.scene);
    });

    const onHashChange = async (event: HashChangeEvent) => {
      event.preventDefault();
      const libraryUrlTokens = parseLibraryTokensFromUrl();
      if (!libraryUrlTokens) {
        if (
          collabAPI?.isCollaborating() &&
          !isCollaborationLink(window.location.href)
        ) {
          collabAPI.stopCollaboration(false);
        }
        webmcpDrawingRef.current = {
          session: randomId(),
          backendId: null,
          loading: true,
        };
        excalidrawAPI.updateScene({ appState: { isLoading: true } });

        const loadingWebmcpDrawing = webmcpDrawingRef.current;
        initializeScene({ collabAPI, excalidrawAPI }).then((data) => {
          if (webmcpDrawingRef.current !== loadingWebmcpDrawing) {
            return;
          }
          webmcpDrawingRef.current = {
            session: randomId(),
            backendId: data.isExternalScene
              ? data.id ?? null
              : data.backendDrawing?.id ?? null,
            loading: false,
            saveTarget: getBackendSaveTarget(data.backendDrawing),
          };
          if (data.backendDrawing || data.isExternalScene) {
            setCurrentProjectFromDrawing(data.backendDrawing ?? {});
          }
          if (data.backendDrawing?.path) {
            updateBrowserRoute(data.backendDrawing.path);
          }
          loadImages(data);
          if (data.scene) {
            excalidrawAPI.updateScene({
              elements: restoreElements(data.scene.elements, null, {
                repairBindings: true,
              }),
              appState: restoreAppState(data.scene.appState, null),
              captureUpdate: CaptureUpdateAction.IMMEDIATELY,
            });
          }
        });
      }
    };

    const syncData = debounce(() => {
      if (isTestEnv()) {
        return;
      }
      if (
        !document.hidden &&
        ((collabAPI && !collabAPI.isCollaborating()) || isCollabDisabled)
      ) {
        const hasUrlDrawingSource = Boolean(
          new URLSearchParams(window.location.search).get("id") ||
            window.location.hash.match(
              /^#json=([a-zA-Z0-9_-]+),([a-zA-Z0-9_-]+)$/,
            ) ||
            window.location.hash.match(/^#url=(.*)$/) ||
            getPathnameDrawingPath() ||
            getCollaborationLinkData(window.location.href),
        );
        if (hasUrlDrawingSource) {
          return;
        }
        // don't sync if local state is newer or identical to browser state
        if (isBrowserStorageStateNewer(STORAGE_KEYS.VERSION_DATA_STATE)) {
          webmcpDrawingRef.current = {
            session: randomId(),
            backendId: null,
            loading: false,
          };
          const localDataState = importFromLocalStorage();
          const username = importUsernameFromLocalStorage();
          setLangCode(getPreferredLanguage());
          excalidrawAPI.updateScene({
            ...localDataState,
            captureUpdate: CaptureUpdateAction.NEVER,
          });
          LibraryIndexedDBAdapter.load().then((data) => {
            if (data) {
              excalidrawAPI.updateLibrary({
                libraryItems: data.libraryItems,
              });
            }
          });
          collabAPI?.setUsername(username || "");
        }

        if (isBrowserStorageStateNewer(STORAGE_KEYS.VERSION_FILES)) {
          const elements = excalidrawAPI.getSceneElementsIncludingDeleted();
          const currFiles = excalidrawAPI.getFiles();
          const fileIds =
            elements?.reduce((acc, element) => {
              if (
                isInitializedImageElement(element) &&
                // only load and update images that aren't already loaded
                !currFiles[element.fileId]
              ) {
                return acc.concat(element.fileId);
              }
              return acc;
            }, [] as FileId[]) || [];
          if (fileIds.length) {
            LocalData.fileStorage
              .getFiles(fileIds)
              .then(({ loadedFiles, erroredFiles }) => {
                if (loadedFiles.length) {
                  excalidrawAPI.addFiles(loadedFiles);
                }
                updateStaleImageStatuses({
                  excalidrawAPI,
                  erroredFiles,
                  elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
                });
              });
          }
        }
      }
    }, SYNC_BROWSER_TABS_TIMEOUT);

    const onUnload = () => {
      LocalData.flushSave();
    };

    const visibilityChange = (event: FocusEvent | Event) => {
      if (event.type === EVENT.BLUR || document.hidden) {
        LocalData.flushSave();
      }
      if (
        event.type === EVENT.VISIBILITY_CHANGE ||
        event.type === EVENT.FOCUS
      ) {
        syncData();
      }
    };

    window.addEventListener(EVENT.HASHCHANGE, onHashChange, false);
    window.addEventListener(EVENT.UNLOAD, onUnload, false);
    window.addEventListener(EVENT.BLUR, visibilityChange, false);
    document.addEventListener(EVENT.VISIBILITY_CHANGE, visibilityChange, false);
    window.addEventListener(EVENT.FOCUS, visibilityChange, false);
    return () => {
      window.removeEventListener(EVENT.HASHCHANGE, onHashChange, false);
      window.removeEventListener(EVENT.UNLOAD, onUnload, false);
      window.removeEventListener(EVENT.BLUR, visibilityChange, false);
      window.removeEventListener(EVENT.FOCUS, visibilityChange, false);
      document.removeEventListener(
        EVENT.VISIBILITY_CHANGE,
        visibilityChange,
        false,
      );
    };
  }, [
    isCollabDisabled,
    collabAPI,
    excalidrawAPI,
    setCurrentProjectFromDrawing,
    setLangCode,
  ]);

  useEffect(() => {
    const unloadHandler = (event: BeforeUnloadEvent) => {
      LocalData.flushSave();

      if (
        excalidrawAPI &&
        LocalData.fileStorage.shouldPreventUnload(
          excalidrawAPI.getSceneElements(),
        )
      ) {
        if (import.meta.env.VITE_APP_DISABLE_PREVENT_UNLOAD !== "true") {
          preventUnload(event);
        } else {
          console.warn(
            "preventing unload disabled (VITE_APP_DISABLE_PREVENT_UNLOAD)",
          );
        }
      }
    };
    window.addEventListener(EVENT.BEFORE_UNLOAD, unloadHandler);
    return () => {
      window.removeEventListener(EVENT.BEFORE_UNLOAD, unloadHandler);
    };
  }, [excalidrawAPI]);

  const onChange = (
    elements: readonly OrderedExcalidrawElement[],
    appState: AppState,
    files: BinaryFiles,
  ) => {
    updateWindowTitle(appState.name);

    const elementsHash = hashElementsVersion(
      excalidrawAPI?.getSceneElements() ?? elements,
    );
    if (savedDrawingHashRef.current === null) {
      savedDrawingHashRef.current = elementsHash;
      setIsDrawingChanged(false);
    } else if (elementsHash !== savedDrawingHashRef.current) {
      setIsDrawingChanged(true);
    }

    if (collabAPI?.isCollaborating()) {
      collabAPI.syncElements(elements);
    }

    // this check is redundant, but since this is a hot path, it's best
    // not to evaludate the nested expression every time
    if (!LocalData.isSavePaused()) {
      LocalData.save(elements, appState, files, () => {
        if (excalidrawAPI) {
          let didChange = false;

          const elements = excalidrawAPI
            .getSceneElementsIncludingDeleted()
            .map((element) => {
              if (
                LocalData.fileStorage.shouldUpdateImageElementStatus(element)
              ) {
                const newElement = newElementWith(element, { status: "saved" });
                if (newElement !== element) {
                  didChange = true;
                }
                return newElement;
              }
              return element;
            });

          if (didChange) {
            excalidrawAPI.updateScene({
              elements,
              captureUpdate: CaptureUpdateAction.NEVER,
            });
          }
        }
      });
    }

    // Render the debug scene if the debug canvas is available
    if (debugCanvasRef.current && excalidrawAPI) {
      debugRenderer(
        debugCanvasRef.current,
        appState,
        elements,
        window.devicePixelRatio,
      );
    }
  };

  const [latestShareableLink, setLatestShareableLink] = useState<string | null>(
    null,
  );
  const [backendDrawingName, setBackendDrawingName] = useState<string | null>(
    null,
  );
  const [isDrawingChanged, setIsDrawingChanged] = useState(false);
  const savedDrawingHashRef = useRef<number | null>(null);
  const savingToBackend = useRef(false);

  useEffect(() => {
    setBackendSaveProjectId(currentBackendProjectId ?? null);
  }, [currentBackendProjectId]);

  const setDrawingAsSaved = useCallback(
    (elements: readonly ExcalidrawElement[]) => {
      savedDrawingHashRef.current = hashElementsVersion(elements);
      setIsDrawingChanged(false);
    },
    [],
  );

  const onExportToBackend = async (
    exportedElements: readonly NonDeletedExcalidrawElement[],
    appState: Partial<AppState>,
    files: BinaryFiles,
  ) => {
    if (exportedElements.length === 0) {
      throw new Error(t("alerts.cannotExportEmptyCanvas"));
    }
    try {
      const { url, errorMessage } = await exportToBackend(
        exportedElements,
        {
          ...appState,
          viewBackgroundColor: appState.exportBackground
            ? appState.viewBackgroundColor
            : getDefaultAppState().viewBackgroundColor,
        },
        files,
      );

      if (errorMessage) {
        throw new Error(errorMessage);
      }

      if (url) {
        setLatestShareableLink(url);
      }
    } catch (error: any) {
      if (error.name !== "AbortError") {
        const { width, height } = appState;
        console.error(error, {
          width,
          height,
          devicePixelRatio: window.devicePixelRatio,
        });
        throw new Error(error.message);
      }
    }
  };

  const onSaveToConfiguredBackend = async (
    exportedElements: readonly NonDeletedExcalidrawElement[],
    appState: Partial<AppState>,
    files: BinaryFiles,
    {
      drawingName: drawingNameOverride,
      projectId,
      quickSave = false,
    }: {
      drawingName?: string | null;
      projectId: string | null;
      quickSave?: boolean;
    },
  ) => {
    if (savingToBackend.current) {
      return;
    }
    if (!quickSave && exportedElements.length === 0) {
      throw new Error(t("alerts.cannotExportEmptyCanvas"));
    }
    const drawing = webmcpDrawingRef.current;
    const savedHash = hashElementsVersion(exportedElements);
    savingToBackend.current = true;
    try {
      const drawingName =
        (drawingNameOverride ?? appState.name ?? "").trim() || null;
      const saveTarget = drawing.saveTarget;

      const { id, path, encryptionKey, errorMessage } = await saveToBackend(
        exportedElements,
        {
          ...appState,
          ...(quickSave ? { name: drawingName } : {}),
          viewBackgroundColor: appState.exportBackground
            ? appState.viewBackgroundColor
            : getDefaultAppState().viewBackgroundColor,
        },
        files,
        {
          drawingName,
          projectId,
          encryptionKey:
            saveTarget?.name === drawingName &&
            saveTarget.projectId === projectId
              ? saveTarget.encryptionKey
              : undefined,
          persistEncryptionKey: true,
          invalidateImageCache: true,
        },
      );

      if (webmcpDrawingRef.current !== drawing) {
        return;
      }
      if (errorMessage) {
        throw new Error(errorMessage);
      }

      if (id) {
        savedDrawingHashRef.current = savedHash;
        setIsDrawingChanged(
          excalidrawAPI
            ? hashElementsVersion(excalidrawAPI.getSceneElements()) !==
                savedHash
            : false,
        );
        if (!quickSave) {
          webmcpDrawingRef.current = {
            session: randomId(),
            backendId: id,
            loading: false,
            saveTarget:
              drawingName && encryptionKey
                ? { name: drawingName, projectId, encryptionKey }
                : undefined,
          };
          setCurrentBackendProjectId(projectId);
          setCurrentBackendProjectName(
            resolveBackendProjectName(projectId) ??
              (projectId === currentBackendProjectId
                ? currentBackendProjectName
                : null),
          );
          setBackendDrawingName(null);
          excalidrawAPI?.updateScene({ appState: { openDialog: null } });
        }
        if (path || !quickSave) {
          updateBrowserRoute(path ?? null, true);
        }
        excalidrawAPI?.setToast({
          message: drawingName
            ? t("toast.fileSavedToFilename").replace(
                "{filename}",
                `"${drawingName}"`,
              )
            : t("toast.fileSaved"),
        });
      }
    } catch (error: any) {
      if (error.name !== "AbortError" && webmcpDrawingRef.current === drawing) {
        const { width, height } = appState;
        console.error(error, {
          width,
          height,
          devicePixelRatio: window.devicePixelRatio,
        });
        throw new Error(error.message);
      }
    } finally {
      savingToBackend.current = false;
    }
  };

  const onSaveShortcut = () => {
    if (!excalidrawAPI) {
      return false;
    }
    const { loading, saveTarget } = webmcpDrawingRef.current;
    const appState = excalidrawAPI.getAppState();
    if (loading || appState.isLoading) {
      return true;
    }
    if (!saveTarget) {
      return false;
    }
    void onSaveToConfiguredBackend(
      excalidrawAPI.getSceneElements(),
      appState,
      excalidrawAPI.getFiles(),
      {
        drawingName: saveTarget.name,
        projectId: saveTarget.projectId,
        quickSave: true,
      },
    ).catch((error: Error) => setErrorMessage(error.message));
    return true;
  };

  const onBackendDrawingNameChange = (nextName: string) => {
    setBackendDrawingName(nextName);
    excalidrawAPI?.updateScene({
      appState: {
        name: nextName,
      },
    });
  };

  const onBackendSaveProjectChange = (nextProjectId: string | null) => {
    setBackendSaveProjectId(nextProjectId);
  };

  const getLoadDialogDrawings = useCallback(
    async (projectId?: string | null) => {
      return listDrawingsFromBackend({
        includeEncryptionKey: true,
        projectId,
      });
    },
    [],
  );

  const getLoadDialogProjects = useCallback(async () => {
    const projects = await listProjectsFromBackend();
    setBackendProjects(projects);
    setBackendProjectsErrorMessage("");

    return projects;
  }, []);

  const onNewDrawing = useCallback(() => {
    webmcpDrawingRef.current = {
      session: randomId(),
      backendId: null,
      loading: false,
    };
    setCurrentBackendProjectId(undefined);
    setCurrentBackendProjectName(null);
    setBackendSaveProjectId(null);
    setBackendDrawingName(null);
    updateBrowserRoute(null, true);
  }, []);

  const onLoadDrawing = useCallback(
    async (drawing: LoadDialogDrawing) => {
      if (!excalidrawAPI) {
        return;
      }

      const encryptionKey = drawing.encryption_key?.trim();
      if (!encryptionKey || encryptionKey.length !== 22) {
        setErrorMessage(t("alerts.invalidEncryptionKey"));
        return;
      }

      const previousDrawing = webmcpDrawingRef.current;
      webmcpDrawingRef.current = {
        session: randomId(),
        backendId: null,
        loading: true,
      };
      const loadingWebmcpDrawing = webmcpDrawingRef.current;
      try {
        const { elements, appState: importedAppState } =
          await importFromBackend(drawing.id, encryptionKey);
        if (webmcpDrawingRef.current !== loadingWebmcpDrawing) {
          return;
        }
        if (!elements) {
          throw new Error(t("alerts.importBackendFailed"));
        }
        const restoredElements = restoreElements(elements, null, {
          repairBindings: true,
          deleteInvisibleElements: true,
        });
        const focusTarget =
          restoredElements.find((element) => element.type === "capsule") ||
          restoredElements.find(isFlowchartNodeElement) ||
          restoredElements[0];
        const restoredAppState = {
          ...restoreAppState(importedAppState, null),
          theme: editorTheme,
          zoom: { value: getNormalizedZoom(1) },
        };
        const drawingName = drawing.name?.trim();
        if (drawingName) {
          restoredAppState.name = drawingName;
        }
        updateWindowTitle(restoredAppState.name);
        updateBrowserRoute(drawing.path ?? null, true);
        setCurrentProjectFromDrawing(drawing);
        setDrawingAsSaved(restoredElements);

        loadingWebmcpDrawing.backendId = drawing.id;
        loadingWebmcpDrawing.saveTarget = getBackendSaveTarget(drawing);
        loadingWebmcpDrawing.loading = false;
        excalidrawAPI.updateScene({
          elements: restoredElements,
          appState: {
            ...restoredAppState,
            openDialog: null,
            isLoading: false,
          },
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });

        await loadBackendFilesIntoScene({
          excalidrawAPI,
          drawingId: drawing.id,
          encryptionKey,
          elements: restoredElements,
        });

        if (webmcpDrawingRef.current !== loadingWebmcpDrawing) {
          return;
        }

        if (focusTarget) {
          requestAnimationFrame(() => {
            excalidrawAPI.scrollToContent(focusTarget, {
              animate: false,
            });
          });
        }
      } catch (error: any) {
        if (webmcpDrawingRef.current === loadingWebmcpDrawing) {
          if (loadingWebmcpDrawing.loading) {
            webmcpDrawingRef.current = previousDrawing;
          }
          setErrorMessage(error.message || t("alerts.importBackendFailed"));
        }
      } finally {
        loadingWebmcpDrawing.loading = false;
      }
    },
    [
      editorTheme,
      excalidrawAPI,
      setCurrentProjectFromDrawing,
      setDrawingAsSaved,
    ],
  );

  const renderCustomStats = (
    elements: readonly NonDeletedExcalidrawElement[],
    appState: UIAppState,
  ) => {
    return (
      <CustomStats
        setToast={(message) => excalidrawAPI!.setToast({ message })}
        appState={appState}
        elements={elements}
      />
    );
  };

  const isOffline = useAtomValue(isOfflineAtom);

  const localStorageQuotaExceeded = useAtomValue(localStorageQuotaExceededAtom);

  const onCollabDialogOpen = useCallback(
    () => setShareDialogState({ isOpen: true, type: "collaborationOnly" }),
    [setShareDialogState],
  );

  // browsers generally prevent infinite self-embedding, there are
  // cases where it still happens, and while we disallow self-embedding
  // by not whitelisting our own origin, this serves as an additional guard
  if (isSelfEmbedding) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          height: "100%",
        }}
      >
        <h1>I'm not a pretzel!</h1>
      </div>
    );
  }

  const ExcalidrawPlusCommand = {
    label: "Excalidraw+",
    category: DEFAULT_CATEGORIES.links,
    predicate: true,
    icon: <div style={{ width: 14 }}>{ExcalLogo}</div>,
    keywords: ["plus", "cloud", "server"],
    perform: () => {
      window.open(
        `${
          import.meta.env.VITE_APP_PLUS_LP
        }/plus?utm_source=excalidraw&utm_medium=app&utm_content=command_palette`,
        "_blank",
      );
    },
  };
  const ExcalidrawPlusAppCommand = {
    label: "Sign up",
    category: DEFAULT_CATEGORIES.links,
    predicate: true,
    icon: <div style={{ width: 14 }}>{ExcalLogo}</div>,
    keywords: [
      "excalidraw",
      "plus",
      "cloud",
      "server",
      "signin",
      "login",
      "signup",
    ],
    perform: () => {
      window.open(
        `${
          import.meta.env.VITE_APP_PLUS_APP
        }?utm_source=excalidraw&utm_medium=app&utm_content=command_palette`,
        "_blank",
      );
    },
  };

  return (
    <div
      style={{ height: "100%" }}
      className={clsx("excalidraw-app", {
        "is-collaborating": isCollaborating,
      })}
    >
      <Excalidraw
        excalidrawAPI={excalidrawRefCallback}
        onChange={onChange}
        initialData={initialStatePromiseRef.current.promise}
        isCollaborating={isCollaborating}
        onPointerUpdate={collabAPI?.onPointerUpdate}
        validateEmbeddable={true}
        renderCustomImageExport={(elements, state, files, selectedOnly) =>
          excalidrawAPI && (
            <ServerExport
              selectedOnly={selectedOnly}
              snapshot={{
                elements,
                files,
                state: { ...excalidrawAPI.getAppState(), ...state },
              }}
            />
          )
        }
        UIOptions={{
          canvasActions: {
            toggleTheme: true,
            export: {
              onExportToBackend,
              renderCustomUI: (
                exportedElements,
                exportedAppState,
                exportedFiles,
              ) => (
                <Card color="primary">
                  <div className="Card-icon">{exportToPlus}</div>
                  <h2>Save to Flow backend</h2>
                  <div className="Card-details">
                    Save encrypted drawing data to your configured Laravel
                    server.
                  </div>
                  <input
                    className="TextInput"
                    type="text"
                    placeholder="Drawing name (optional)"
                    value={backendDrawingName ?? exportedAppState.name ?? ""}
                    onChange={(event) =>
                      onBackendDrawingNameChange(event.target.value)
                    }
                    style={{
                      width: "100%",
                      marginTop: "0.5rem",
                      marginBottom: "0.5rem",
                    }}
                    data-testid="backend-save-name-input"
                  />
                  <label
                    htmlFor="backend-save-project-select"
                    style={{ fontSize: "0.75rem", fontWeight: 500 }}
                  >
                    Projekt
                  </label>
                  <select
                    id="backend-save-project-select"
                    className="TextInput"
                    value={backendSaveProjectId ?? NO_BACKEND_PROJECT_VALUE}
                    onChange={(event) =>
                      onBackendSaveProjectChange(
                        event.target.value === NO_BACKEND_PROJECT_VALUE
                          ? null
                          : event.target.value,
                      )
                    }
                    style={{
                      width: "100%",
                      marginBottom: "0.5rem",
                    }}
                    data-testid="backend-save-project-select"
                  >
                    <option value={NO_BACKEND_PROJECT_VALUE}>
                      Kein Projekt
                    </option>
                    {backendSaveProjectId &&
                      !backendProjects.some(
                        (project) => project.id === backendSaveProjectId,
                      ) && (
                        <option value={backendSaveProjectId}>
                          {currentBackendProjectName ||
                            `Projekt ${backendSaveProjectId}`}
                        </option>
                      )}
                    {backendProjects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                  {backendProjectsErrorMessage && (
                    <div
                      style={{
                        color: "var(--color-error)",
                        fontSize: "0.75rem",
                        marginBottom: "0.5rem",
                      }}
                    >
                      {backendProjectsErrorMessage}
                    </div>
                  )}
                  <ToolButton
                    className="Card-button"
                    type="button"
                    title="Save to Flow backend"
                    aria-label="Save to Flow backend"
                    showAriaLabel={true}
                    onClick={async () => {
                      try {
                        trackEvent("export", "backend", `ui (${getFrame()})`);
                        await onSaveToConfiguredBackend(
                          exportedElements,
                          exportedAppState,
                          exportedFiles,
                          {
                            drawingName: backendDrawingName,
                            projectId: backendSaveProjectId,
                          },
                        );
                      } catch (error: any) {
                        setErrorMessage(error.message);
                      }
                    }}
                    data-testid="backend-save-button"
                  />
                </Card>
              ),
            },
          },
        }}
        langCode={langCode}
        renderCustomStats={renderCustomStats}
        detectScroll={false}
        handleKeyboardGlobally={true}
        autoFocus={true}
        theme={editorTheme}
        renderTopRightUI={(isMobile) => {
          if (isMobile || !collabAPI || isCollabDisabled) {
            return null;
          }

          return null;
        }}
        onLinkOpen={(element, event) => {
          if (element.link && isElementLink(element.link)) {
            event.preventDefault();
            excalidrawAPI?.scrollToContent(element.link, { animate: true });
          }
        }}
        getLoadDialogDrawings={getLoadDialogDrawings}
        getLoadDialogProjects={getLoadDialogProjects}
        defaultLoadDialogProjectId={currentBackendProjectId}
        backendProjectName={currentProjectName}
        isDrawingChanged={isDrawingChanged}
        onLoadDrawing={onLoadDrawing}
        onLoadLocalDrawing={onNewDrawing}
        onSaveShortcut={onSaveShortcut}
        onNewDrawing={onNewDrawing}
      >
        <DefaultSidebar.Trigger style={{ display: "none" }} />
        <AppMainMenu
          onCollabDialogOpen={onCollabDialogOpen}
          isCollaborating={isCollaborating}
          isCollabEnabled={!isCollabDisabled}
          theme={appTheme}
          setTheme={(theme) => setAppTheme(theme)}
        />
        <AppWelcomeScreen
          onCollabDialogOpen={onCollabDialogOpen}
          isCollabEnabled={!isCollabDisabled}
        />
        <OverwriteConfirmDialog>
          <OverwriteConfirmDialog.Actions.ExportToImage />
          <OverwriteConfirmDialog.Actions.SaveToDisk />
        </OverwriteConfirmDialog>
        <AppFooter onChange={() => excalidrawAPI?.refresh()} />
        {excalidrawAPI && <AIComponents excalidrawAPI={excalidrawAPI} />}

        <TTDDialogTrigger />
        {isCollaborating && isOffline && (
          <div className="alertalert--warning">
            {t("alerts.collabOfflineWarning")}
          </div>
        )}
        {localStorageQuotaExceeded && (
          <div className="alert alert--danger">
            {t("alerts.localStorageQuotaExceeded")}
          </div>
        )}
        {latestShareableLink && (
          <ShareableLinkDialog
            link={latestShareableLink}
            onCloseRequest={() => setLatestShareableLink(null)}
            setErrorMessage={setErrorMessage}
          />
        )}
        {excalidrawAPI && !isCollabDisabled && (
          <Collab excalidrawAPI={excalidrawAPI} />
        )}

        <ShareDialog
          collabAPI={collabAPI}
          onExportToBackend={async () => {
            if (excalidrawAPI) {
              try {
                await onExportToBackend(
                  excalidrawAPI.getSceneElements(),
                  excalidrawAPI.getAppState(),
                  excalidrawAPI.getFiles(),
                );
              } catch (error: any) {
                setErrorMessage(error.message);
              }
            }
          }}
        />

        <AppSidebar />

        {errorMessage && (
          <ErrorDialog onClose={() => setErrorMessage("")}>
            {errorMessage}
          </ErrorDialog>
        )}

        <CommandPalette
          customCommandPaletteItems={[
            {
              label: t("labels.liveCollaboration"),
              category: DEFAULT_CATEGORIES.app,
              keywords: [
                "team",
                "multiplayer",
                "share",
                "public",
                "session",
                "invite",
              ],
              icon: usersIcon,
              perform: () => {
                setShareDialogState({
                  isOpen: true,
                  type: "collaborationOnly",
                });
              },
            },
            {
              label: t("roomDialog.button_stopSession"),
              category: DEFAULT_CATEGORIES.app,
              predicate: () => !!collabAPI?.isCollaborating(),
              keywords: [
                "stop",
                "session",
                "end",
                "leave",
                "close",
                "exit",
                "collaboration",
              ],
              perform: () => {
                if (collabAPI) {
                  collabAPI.stopCollaboration();
                  if (!collabAPI.isCollaborating()) {
                    setShareDialogState({ isOpen: false });
                  }
                }
              },
            },
            {
              label: t("labels.share"),
              category: DEFAULT_CATEGORIES.app,
              predicate: true,
              icon: share,
              keywords: [
                "link",
                "shareable",
                "readonly",
                "export",
                "publish",
                "snapshot",
                "url",
                "collaborate",
                "invite",
              ],
              perform: async () => {
                setShareDialogState({ isOpen: true, type: "share" });
              },
            },
            {
              label: "GitHub",
              icon: GithubIcon,
              category: DEFAULT_CATEGORIES.links,
              predicate: true,
              keywords: [
                "issues",
                "bugs",
                "requests",
                "report",
                "features",
                "social",
                "community",
              ],
              perform: () => {
                window.open(
                  "https://github.com/excalidraw/excalidraw",
                  "_blank",
                  "noopener noreferrer",
                );
              },
            },
            {
              label: t("labels.followUs"),
              icon: XBrandIcon,
              category: DEFAULT_CATEGORIES.links,
              predicate: true,
              keywords: ["twitter", "contact", "social", "community"],
              perform: () => {
                window.open(
                  "https://x.com/excalidraw",
                  "_blank",
                  "noopener noreferrer",
                );
              },
            },
            {
              label: t("labels.discordChat"),
              category: DEFAULT_CATEGORIES.links,
              predicate: true,
              icon: DiscordIcon,
              keywords: [
                "chat",
                "talk",
                "contact",
                "bugs",
                "requests",
                "report",
                "feedback",
                "suggestions",
                "social",
                "community",
              ],
              perform: () => {
                window.open(
                  "https://discord.gg/UexuTaE",
                  "_blank",
                  "noopener noreferrer",
                );
              },
            },
            {
              label: "YouTube",
              icon: youtubeIcon,
              category: DEFAULT_CATEGORIES.links,
              predicate: true,
              keywords: ["features", "tutorials", "howto", "help", "community"],
              perform: () => {
                window.open(
                  "https://youtube.com/@excalidraw",
                  "_blank",
                  "noopener noreferrer",
                );
              },
            },
            ...(isExcalidrawPlusSignedUser
              ? [
                  {
                    ...ExcalidrawPlusAppCommand,
                    label: "Sign in / Go to Excalidraw+",
                  },
                ]
              : [ExcalidrawPlusCommand, ExcalidrawPlusAppCommand]),

            {
              label: t("overwriteConfirm.action.excalidrawPlus.button"),
              category: DEFAULT_CATEGORIES.export,
              icon: exportToPlus,
              predicate: true,
              keywords: ["plus", "export", "save", "backup"],
              perform: () => {
                if (excalidrawAPI) {
                  exportToExcalidrawPlus(
                    excalidrawAPI.getSceneElements(),
                    excalidrawAPI.getAppState(),
                    excalidrawAPI.getFiles(),
                    excalidrawAPI.getName(),
                  );
                }
              },
            },
            {
              ...CommandPalette.defaultItems.toggleTheme,
              perform: () => {
                setAppTheme(
                  editorTheme === THEME.DARK ? THEME.LIGHT : THEME.DARK,
                );
              },
            },
            {
              label: t("labels.installPWA"),
              category: DEFAULT_CATEGORIES.app,
              predicate: () => !!pwaEvent,
              perform: () => {
                if (pwaEvent) {
                  pwaEvent.prompt();
                  pwaEvent.userChoice.then(() => {
                    // event cannot be reused, but we'll hopefully
                    // grab new one as the event should be fired again
                    pwaEvent = null;
                  });
                }
              },
            },
          ]}
        />
        {isVisualDebuggerEnabled() && excalidrawAPI && (
          <DebugCanvas
            appState={excalidrawAPI.getAppState()}
            scale={window.devicePixelRatio}
            ref={debugCanvasRef}
          />
        )}
      </Excalidraw>
    </div>
  );
};

const ExcalidrawApp = () => {
  const isCloudExportWindow =
    window.location.pathname === "/excalidraw-plus-export";
  if (isCloudExportWindow) {
    return <ExcalidrawPlusIframeExport />;
  }

  return (
    <TopErrorBoundary>
      <Provider store={appJotaiStore}>
        <ExcalidrawWrapper />
      </Provider>
    </TopErrorBoundary>
  );
};

export default ExcalidrawApp;
