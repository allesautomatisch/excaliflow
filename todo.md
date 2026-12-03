# Excaliflow / BPD TODO

Source of truth: `PLAN.md`. Always update `PLAN.md` first, then reflect changes here. This file is for quick reference and task tracking.

## ROI frames

- [x] Switch the ROI cost graph between euros and hours in the frame assumptions and persist the choice for the editor and image exports.
- [x] Add workday and monthly revenue and show revenue amounts and their intervals on steps and frames in the editor and image exports.
- [x] Model step revenue and automated throughput and show both charts and net results together in the editor and exports.
- [x] Show a lower-left frame effort summary grouped by run, day and month in the editor and image exports.
- [x] Toggle frame ROI with R and edit node effort or savings with M or Shift+M.
- [x] Include visible ROI charts at their saved positions in PNG downloads, previews, and saved PNG views.
- [x] Include frames and their steps in Markdown exports and report assumptions, annual costs, and step estimates for enabled ROI frames.
- [x] Render saved SVG views with German labels and amounts by default. Label the ROI count in the editor and SVG as steps.
- [x] Count nodes with no saved effort at zero cost and remove the example-effort note from the editor and SVG.
- [x] Show recurring annual costs when they differ from the first year in the editor and image exports. On hover, show cumulative savings or extra costs through the selected month.
- [x] Show only the effort heading in the node menu summary.
- [x] Drag ROI charts by their header, snap to frame edges, and preserve placement through moves, backend reloads, and SVG export.
- [x] Default ROI setup cost and frame time savings to zero, and show the automation comparison when either assumption or a frame member’s time-saving percentage is nonzero in the editor and exports.
- [x] Include visible ROI charts in SVG exports and saved SVG views, including frame-only exports.
- [x] Show compact effort captions in the lower-left corner of flowchart nodes, switching to hours:minutes above 60 minutes. Show an explicit node savings percentage in parentheses.
- [x] Add a frame context-menu switch, live node count, and 12-month cost chart.
- [x] Add per-node effort and frame assumptions, and verify drag-in/out, undo, and a drawing file round trip in the editor.
- [x] Align the ROI axis labels with the legend and size their column to the amounts displayed.
- [x] Support nullable per-node savings and negative time savings on frames and nodes. Verify visibility and ROI values after a named Flow backend save and reload.

## Milestone 1 (stabilize defaults + create flow)

- [x] Learn plan and read source code to understand where to implement changes.
- [x] Check which features might already be implemented or partially implemented
- [x] Set default font size to small
- [x] Set default font family to built-in Comic Shanns
- [x] Enforce Comic Shanns for new nodes regardless of last-used font
- [x] Force Triangle arrowhead for newly created arrows (toolbar + `+` flow creation), regardless of last-used arrowhead
- [x] Force sharp corners for newly created nodes (tool-created and `+`-created), regardless of previously selected roundness
- [x] Snap dragged shapes to the selected grid size in BPD mode (default `120px`); hold Ctrl/Cmd to temporarily disable snap for free positioning
- [x] Keep arrows on a fixed `20px` snap grid regardless of the selected node grid size
- [x] Keep visible grid dots rendered at a fixed `20px` spacing regardless of the selected snap grid size
- [x] Make the grid visible by default
- [x] Apply default node size for sub-50x50 accidental drags
- [x] Use half-default-size threshold for drag fallback, and only fallback when dragged width and height are both below threshold
- [x] Double default node size

## Milestone 2 (new shapes/tools)

- [x] Add Parallelogram tool (toolbar + element type + rendering + icons)
- [x] Add Capsule/Pill tool (toolbar + element type + rendering + icons)

## Milestone 3 ("Add next step" handle)

- [x] Add handle/button to create next step + elbow-arrow binding
- [x] QoL: keyboard/flow optimizations for BPD
- [x] Make `+` button directional (top/right/bottom/left) and create next node in clicked side direction
- [x] Make `+` always create Step shape (blue square / rectangle)
- [x] Auto-focus text editing when creating a node via `+`, so typing can start immediately
- [x] Add adjacent shape-switch popup button with toolbar-like shape buttons and popup-priority shortcuts
- [x] Delete associated arrows automatically when deleting a shape
- [x] Set BPD default node size to `120x120` for all BPD node shapes, including capsule
- [x] Set `+` / `Cmd/Ctrl + Arrow` flowchart spacing to square-grid gaps (`120x120`)
- [x] Force `+` / `Cmd/Ctrl + Arrow` created nodes to default size (`120x120`) regardless of source node size
- [x] Align `Cmd/Ctrl + Arrow` preview placement constants with `+` node creation
- [x] Align `Cmd/Ctrl + Arrow` preview arrowheads with `+` node creation defaults
- [x] Auto-start typing in first node after committing `Cmd/Ctrl + Arrow` flowchart creation
- [x] Reverse keyboard flowchart arrows live with Shift and allow a 300 ms Shift release grace period at commit
- [x] Start keyboard flowchart creation directly from a node's text editor
- [x] Fix keyboard multi-add text focus race (select new node via `flushSync` before edit)
- [x] Finish node text editing with `Enter` and insert a line break with `Ctrl/Cmd + Enter`
- [x] Keep the node selected when `Enter` finishes an empty node label
- [x] Ensure keyboard flow-created nodes always use Step shape/color (not selected-node style)
- [x] Make `D` shortcut context-aware: selected flow node -> diamond conversion, otherwise diamond tool
- [x] Extend context-aware conversion to `G/R/O/C` for flow nodes (otherwise select corresponding tool)
- [x] Show letter shortcuts (`R/D/G/O/C`) in `+` menu shape-switch popup instead of numeric keys
- [x] Add flowchart node icon selector in shape-switch popup with `none` + `automatic` options
- [x] Add flowchart node icon rendering in canvas and SVG export output (top-right corner)

## Milestone 4 (Flow visualization prototype)

- [x] Add flow mode toggle in context menu (Zen-style integration).
- [x] Add flow simulation rendering pipeline for particles in the interactive renderer.
- [x] Add flow node topology extraction from flowchart nodes + arrows.
- [x] Add particle spawn/advance logic and sink-node termination for particles.

## Milestone 5 (Swim lanes container)

- [x] Add Swim Lanes tool to the extra tools menu (desktop + mobile)
- [x] Add `swimlane` element model, rendering, export support, and equal divider spacing
- [x] Reuse frame-style parenting/membership behavior for swim lanes
- [x] Add Stats-panel authoring for swimlane line count
- [x] Auto-create and keep one headline text label per swimlane lane in sync with resize/line-count changes
- [x] Add focused swimlane element tests and keep TypeScript clean

## Milestone 6 (WebMCP access to existing flowchart features)

- [x] Register `flow_get_context` and `flow_apply_operations` with strict discovery/validation schemas
- [x] Reuse existing node placement, conversion, binding/text/container helpers and insertion graph shifting
- [x] Apply atomic operation batches with one undo step and temporary references
- [x] Guard drawing switches, stale revisions, repeated request IDs, locked elements, active edits and cancellation
- [x] Clean up native and legacy registrations on unmount/remount; retain normal editor without WebMCP
- [x] Verify actual native discovery/execution in the requested Codex Browser, including insertion, Undo/Redo, rollback, retries and manual/drawing conflicts
- [x] Complete focused regression tests, package/app typechecks, affected-file lint and local build/load checks
- [x] Document tool contracts, concrete native example batches, prerequisites and manual checks

## Milestone 7 (Compact WebMCP catalog)

- [x] Derive discovery, strict validation and optional help/examples from shared operation contracts
- [x] Add read-only `flow_help` without adding new diagram editing capabilities
- [x] Advertise common create/connect example and return actual committed element confirmations
- [x] Add catalog size budgets and fresh-session/strict-validation regression tests
- [x] Verify fresh native Browser session, optional insertion help, build/typecheck/lint and local load
- [x] Update reference and record measured catalog size and acceptance evidence

## Milestone 8 (WebMCP Flow conventions)

- [x] Put shared Flow rules in discovery descriptions, structured context and optional help
- [x] Replace public raw geometry/text operations with semantic steps and explicit loops
- [x] Compose existing placement, binding, conversion and insertion functions
- [x] Enforce concise labels, standard grid geometry, chronological placement and atomic rollback
- [x] Add meaningful regression coverage for branches, loops, insertion, Undo/Redo and invalid batches
- [x] Complete native Browser, typecheck, lint, build and local-load acceptance
- [x] Update reference with contract v3, agent guidance and validation limits

## Milestone 9 (Loop return conventions)

- [x] Teach bottom exit/entry, lower returning nodes and node-clearance rules through WebMCP
- [x] Wrap existing node movement, bottom bindings and fixed elbow segment editing
- [x] Add semantic repair of existing loop edges while preserving IDs and labels
- [x] Test detours, source lowering, idempotence, Undo/Redo and atomic overlap rejection
- [x] Complete typecheck/lint/build/load checks
- [x] Verify bottom ports, node clearance, IDs, idempotence and Undo/Redo in native Browser
- [x] Repair both webinar loopbacks and update the reference
- [x] Export the actual drawing with final nested-loop ordering; verify no node or loop crossings
- [ ] Re-open the final exported drawing in Browser after its connection recovers

## Milestone 10 (Fresh Codex session experiments)

- [x] Define a fixed human-level prompt, isolated new projectless threads and comparable evaluation criteria
- [x] Run baseline experiments with evidenced empty starts and save screenshots/results
- [x] Adapt built-in WebMCP guidance based on observed results
- [x] Run new independent comparison threads and preserve their screenshots/results
- [x] Complete source checks and chronological report with limitations

## Milestone 11 (WebMCP export)

- [x] Register compact `export_as` with all four formats and save/clipboard/server destinations
- [x] Reuse existing exporters and expose image dialog options without mutating editor preferences
- [x] Guard snapshots, session/revision, invalid input, cancellation and active file handles
- [x] Test real format outputs, image flags and registration plus native Browser export
- [x] Complete typecheck/lint/build/load checks and update reference

- [x] Add server batch uploads with shared UUID and public exports route in Laravel
- [x] Add manual image-dialog server export and format selection
- [x] Add an icon-only copy button beside each published export link
- [x] Document production Flow host routing and upload/storage configuration

- [x] Wire `/api/v2/exports` and `/exports/` in repository Docker and Vercel hosting configurations
- [x] Deploy frontend/backend and apply export proxy configuration on the live Flow host
- [x] Verify all four public formats and exclude exports from Markdown URL rewriting and offline navigation

## Ops

- [x] Make the Vite lint checker use repository ignore rules so changing build output cannot crash the local server.
- [x] Clear ESLint warnings across the repository and verify the strict lint check.

- [x] Add a feature flag (`VITE_APP_ENABLE_LOCAL_STORAGE`) to allow enabling/disabling scene localStorage persistence, and default persistence off.
- [ ] Keep Vite + Basic-auth proxy running; auto-restart if killed
- [x] Keep TypeScript checker at 0 errors
- [x] Add project-aware Flow backend save/load support with nullable project filtering
- [x] Scope drawing editor and public export links by project slug and preserve legacy root links
- [x] Default the load dialog to the `Alles Automatisch` project when no flow is open
- [x] Group the load dialog project menu with ordered root projects and a hover/click/keyboard-accessible `Kunden` submenu
- [x] Reduce phone load dialog margins and show only drawing names and compact timestamps in the rows.
- [x] Persist encrypted clipboard/imported images with Flow backend drawings and restore them on load
- [x] Save loaded named Flows directly to their existing backend name and project with Ctrl+S or Cmd+S.

## QoL

- [x] Add a context-menu toggle for selection box metrics and keep it hidden by default
- [x] Add Generate menu action to copy process diagrams as deterministic Markdown
- [x] Use `sonst` as the fallback label for the last unlabeled decision branch
- [x] Separate disconnected flows and emit frame/swimlane lane headings in Markdown export
- [x] Include free text blocks between flows in Markdown export
- [x] Include target node text on Decision branch targets
- [x] Simplify Markdown export to unordered list without node ids or arrow target ids
- [x] Use `zurück zu` for Decision branches targeting already exported nodes
- [x] Export both engine diagrams in `samples/` as PNG references for Markdown export improvements
- [x] Save the existing Markdown export output for both engine diagrams beside their source files in `samples/`
- [x] Nest Markdown branch routes, preserve return/shared-destination connections, and regenerate both sample exports
- [x] Disambiguate Markdown destinations, mark unlabeled exits neutrally, and separate independent entries/shared flows
- [x] Recover original `_v0` sample exports and preserve previous exports while generating `_v2`
- [x] Remove the “Gemeinsamer Ablauf: ” heading prefix and generate versioned `_v3` Markdown samples
- [x] Remove the introductory Markdown reference explanation without regenerating sample exports
- [x] Inline shared linear runs of at most three steps at each reference while preserving decision boundaries, labels and loops
- [x] Generate both `_v4.md` sample exports with the current algorithm

## Private editor access

- [x] Connect the main Laravel login to a separate Flow session.
- [x] Gate the editor and private API while keeping published export URLs readable.
- [x] Bypass Flow authentication in Laravel's local environment for quick editor/API testing, with an opt-out and production guard.
- [x] Verify the cross-host login in the local browser and check the API and export boundaries.
- [x] Install the Forge proxy routes, deploy both applications and verify the anonymous redirect, API denial and public SVG access on production.
- [ ] Confirm the handoff on production with the owner’s account.

## Stable flow image URLs

- [x] Add lazy PNG/SVG rendering and known private cache paths.
- [x] Invalidate both formats only after Save to Flow backend and attached-image uploads succeed.
- [x] Preserve export preferences and reuse existing rendering, fonts and encrypted assets.
- [x] Add extension routing, PWA exclusions, cache lifecycle tests and local route verification.
- [x] Activate Forge extension routing and install matching Chromium on the production backend; verify the production URLs without authentication and confirm cache reuse.

- [x] Add public `/<slug>.md` with the clipboard Markdown exporter and shared PNG/SVG cache invalidation, hosting routes and PWA exclusions.
