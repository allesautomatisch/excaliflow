import { frameMarkdown } from "./flowchartFrameMarkdown";
import { getBoundTextElement } from "./textElement";
import { getSwimlaneLaneCount } from "./swimlane";
import {
  getSwimlaneLabelLaneIndex,
  isSwimlaneLabelElement,
} from "./swimlaneLabels";
import {
  isArrowElement,
  isFlowchartNodeElement,
  isFrameElement,
  isSwimlaneElement,
  isTextElement,
} from "./typeChecks";

import type { MarkdownFrame } from "./flowchartFrameMarkdown";
import type {
  ElementsMap,
  ExcalidrawArrowElement,
  ExcalidrawElement,
  ExcalidrawFlowchartNodeElement,
  ExcalidrawSwimlaneElement,
  ExcalidrawTextElement,
} from "./types";

type ProcessNode = {
  element: ExcalidrawFlowchartNodeElement;
  text: string;
};

type ProcessEdge = {
  element: ExcalidrawArrowElement;
  from: string;
  label: string | null;
  to: string;
};

type ProcessSection = {
  id: string;
  title: string;
};

type ProcessTextBlock = {
  element: ExcalidrawTextElement;
  text: string;
};

type OrderedProcessNodes = {
  flowStartNodeIds: Set<string>;
  orderedNodes: ProcessNode[];
};

const DEFAULT_PROCESS_NAME = "Unbenannt";
const DEFAULT_EDGE_LABEL = "weiter";

const normalizeInlineText = (text: string) => text.replace(/\s+/g, " ").trim();

const normalizeBlockText = (text: string) =>
  text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const compareStrings = (first: string, second: string) =>
  first < second ? -1 : first > second ? 1 : 0;

const getExplicitNodeIdFromText = (text: string) => {
  const match = text.match(/^([A-Za-z][A-Za-z0-9]{0,2}|\d{1,3}):\s+(.+)$/);

  if (!match) {
    return null;
  }

  return {
    id: match[1],
    text: normalizeInlineText(match[2]),
  };
};

const getElementText = (
  element: ExcalidrawElement,
  elementsMap: ElementsMap,
) => {
  const boundText = getBoundTextElement(element, elementsMap);

  return normalizeInlineText(boundText?.originalText || boundText?.text || "");
};

const compareElementsByPosition = (
  first: ExcalidrawElement,
  second: ExcalidrawElement,
) => {
  return (
    first.y - second.y ||
    first.x - second.x ||
    compareStrings(first.id, second.id)
  );
};

const compareNodesByPosition = (first: ProcessNode, second: ProcessNode) =>
  compareElementsByPosition(first.element, second.element);

const getOutgoingEdges = (edges: ProcessEdge[]) => {
  const outgoingEdges = new Map<string, ProcessEdge[]>();

  for (const edge of edges) {
    const outgoing = outgoingEdges.get(edge.from) ?? [];
    outgoing.push(edge);
    outgoingEdges.set(edge.from, outgoing);
  }

  return outgoingEdges;
};

const getComponentStartNodes = (nodes: ProcessNode[], edges: ProcessEdge[]) => {
  const componentNodeIds = new Set(nodes.map((node) => node.element.id));
  const incomingCount = new Map(nodes.map((node) => [node.element.id, 0]));

  for (const edge of edges) {
    if (componentNodeIds.has(edge.from) && componentNodeIds.has(edge.to)) {
      incomingCount.set(edge.to, (incomingCount.get(edge.to) ?? 0) + 1);
    }
  }

  return nodes
    .filter((node) => incomingCount.get(node.element.id) === 0)
    .sort(compareNodesByPosition);
};

const getConnectedNodeComponents = (
  nodes: ProcessNode[],
  edges: ProcessEdge[],
) => {
  const nodeById = new Map(nodes.map((node) => [node.element.id, node]));
  const neighborsByNodeId = new Map<string, Set<string>>(
    nodes.map((node) => [node.element.id, new Set<string>()]),
  );

  for (const edge of edges) {
    if (!nodeById.has(edge.from) || !nodeById.has(edge.to)) {
      continue;
    }

    neighborsByNodeId.get(edge.from)?.add(edge.to);
    neighborsByNodeId.get(edge.to)?.add(edge.from);
  }

  const sortedNodes = [...nodes].sort(compareNodesByPosition);
  const visited = new Set<string>();
  const components: ProcessNode[][] = [];

  for (const node of sortedNodes) {
    if (visited.has(node.element.id)) {
      continue;
    }

    const component: ProcessNode[] = [];
    const queue = [node];
    visited.add(node.element.id);

    while (queue.length > 0) {
      const nextNode = queue.shift()!;
      component.push(nextNode);

      const neighbors = [...(neighborsByNodeId.get(nextNode.element.id) ?? [])]
        .map((nodeId) => nodeById.get(nodeId))
        .filter((neighbor): neighbor is ProcessNode => !!neighbor)
        .sort(compareNodesByPosition);

      for (const neighbor of neighbors) {
        if (!visited.has(neighbor.element.id)) {
          visited.add(neighbor.element.id);
          queue.push(neighbor);
        }
      }
    }

    components.push(component.sort(compareNodesByPosition));
  }

  return components;
};

const getOrderedComponentNodes = (
  nodes: ProcessNode[],
  startNodes: ProcessNode[],
  outgoingEdges: Map<string, ProcessEdge[]>,
  nodeById: Map<string, ProcessNode>,
) => {
  const componentNodeIds = new Set(nodes.map((node) => node.element.id));
  const sortedNodes = [...nodes].sort(compareNodesByPosition);
  const roots = startNodes.length > 0 ? startNodes : sortedNodes.slice(0, 1);
  const visited = new Set<string>();
  const orderedNodes: ProcessNode[] = [];

  const traverseFrom = (root: ProcessNode) => {
    const queued = new Set<string>();
    const queue = [root];
    queued.add(root.element.id);

    while (queue.length > 0) {
      const nextNode = queue.shift()!;

      if (visited.has(nextNode.element.id)) {
        continue;
      }

      visited.add(nextNode.element.id);
      orderedNodes.push(nextNode);

      const successors = (outgoingEdges.get(nextNode.element.id) ?? [])
        .map((edge) => nodeById.get(edge.to))
        .filter(
          (successor): successor is ProcessNode =>
            !!successor && componentNodeIds.has(successor.element.id),
        )
        .sort(compareNodesByPosition);

      for (const successor of successors) {
        if (
          !visited.has(successor.element.id) &&
          !queued.has(successor.element.id)
        ) {
          queued.add(successor.element.id);
          queue.push(successor);
        }
      }
    }
  };

  for (const root of roots) {
    traverseFrom(root);
  }

  while (orderedNodes.length < nodes.length) {
    const nextUnvisited = sortedNodes.find(
      (node) => !visited.has(node.element.id),
    );

    if (!nextUnvisited) {
      break;
    }

    traverseFrom(nextUnvisited);
  }

  return orderedNodes;
};

const getOrderedNodes = (
  nodes: ProcessNode[],
  edges: ProcessEdge[],
): OrderedProcessNodes => {
  const nodeById = new Map(nodes.map((node) => [node.element.id, node]));
  const outgoingEdges = getOutgoingEdges(edges);
  const components = getConnectedNodeComponents(nodes, edges)
    .map((nodes) => ({
      nodes,
      startNodes: getComponentStartNodes(nodes, edges),
    }))
    .sort((first, second) =>
      compareNodesByPosition(
        first.startNodes[0] ?? first.nodes[0],
        second.startNodes[0] ?? second.nodes[0],
      ),
    );
  const orderedNodes: ProcessNode[] = [];
  const flowStartNodeIds = new Set<string>();

  for (const component of components) {
    const orderedComponentNodes = getOrderedComponentNodes(
      component.nodes,
      component.startNodes,
      outgoingEdges,
      nodeById,
    );

    if (orderedComponentNodes[0]) {
      flowStartNodeIds.add(orderedComponentNodes[0].element.id);
    }

    orderedNodes.push(...orderedComponentNodes);
  }

  return {
    flowStartNodeIds,
    orderedNodes,
  };
};

const getSortedOutgoingEdges = (
  edges: ProcessEdge[],
  nodeByElementId: Map<string, ProcessNode>,
) => {
  return [...edges].sort((first, second) => {
    const firstTarget = nodeByElementId.get(first.to);
    const secondTarget = nodeByElementId.get(second.to);

    return (
      compareStrings(
        first.label ?? DEFAULT_EDGE_LABEL,
        second.label ?? DEFAULT_EDGE_LABEL,
      ) ||
      (firstTarget && secondTarget
        ? compareElementsByPosition(firstTarget.element, secondTarget.element)
        : 0) ||
      compareElementsByPosition(first.element, second.element)
    );
  });
};

// A shared destination can be reached from independent routes. A loop returning
// to a node that every path to its source already passed is not a new entry.
const getRouteLayout = (nodes: ProcessNode[], edges: ProcessEdge[]) => {
  const entryIds = new Set<string>();
  const sharedIds = new Set<string>();
  const multipleEntryIds = new Set<string>();
  const outgoing = getOutgoingEdges(edges);
  const incoming = new Map<string, Set<string>>();
  for (const edge of edges) {
    const sources = incoming.get(edge.to) ?? new Set<string>();
    sources.add(edge.from);
    incoming.set(edge.to, sources);
  }
  for (const component of getConnectedNodeComponents(nodes, edges)) {
    const roots = getComponentStartNodes(component, edges);
    const reached = new Set<string>();
    const visit = (id: string) => {
      const pending = [id];
      while (pending.length) {
        const current = pending.pop()!;
        if (reached.has(current)) {
          continue;
        }
        reached.add(current);
        pending.push(...(outgoing.get(current) ?? []).map((edge) => edge.to));
      }
    };
    for (const root of roots) {
      visit(root.element.id);
    }
    // Cyclic components can have no zero-incoming node, or several source cycles.
    for (const node of component) {
      if (!reached.has(node.element.id)) {
        roots.push(node);
        visit(node.element.id);
      }
    }
    const rootIds = new Set(roots.map((node) => node.element.id));
    for (const id of rootIds) {
      entryIds.add(id);
      if (roots.length > 1) {
        multipleEntryIds.add(id);
      }
    }
    const ids = component.map((node) => node.element.id);
    const dominators = new Map(
      ids.map((id) => [id, new Set(rootIds.has(id) ? [id] : ids)]),
    );
    let changed = true;
    while (changed) {
      changed = false;
      for (const id of ids) {
        if (rootIds.has(id)) {
          continue;
        }
        const sources = [...(incoming.get(id) ?? [])];
        const next = new Set([
          id,
          ...ids.filter((candidate) =>
            sources.every((source) => dominators.get(source)!.has(candidate)),
          ),
        ]);
        const previous = dominators.get(id)!;
        if (
          next.size !== previous.size ||
          [...next].some((value) => !previous.has(value))
        ) {
          dominators.set(id, next);
          changed = true;
        }
      }
    }
    for (const id of ids) {
      const independentSources = [...(incoming.get(id) ?? [])].filter(
        (source) => !dominators.get(source)!.has(id),
      );
      if (!rootIds.has(id) && independentSources.length > 1) {
        sharedIds.add(id);
      }
    }
  }
  return { entryIds, sharedIds, multipleEntryIds, incoming };
};

// Inline only a complete short linear run. Decisions, forks and longer runs
// remain named destinations; cyclic runs must never be expanded repeatedly.
const getShortSharedRoutes = (
  sharedIds: Set<string>,
  nodes: Map<string, ProcessNode>,
  outgoing: Map<string, ProcessEdge[]>,
) => {
  const routes = new Map<
    string,
    { nodes: ProcessNode[]; exit: ProcessEdge | null }
  >();
  for (const id of sharedIds) {
    const route: ProcessNode[] = [];
    const seen = new Set<string>();
    let current = nodes.get(id)!;
    let exit: ProcessEdge | null = null;
    while (true) {
      if (seen.has(current.element.id)) {
        break;
      }
      const edges = outgoing.get(current.element.id) ?? [];
      if (current.element.type === "diamond" || edges.length > 1) {
        if (route.length) {
          routes.set(id, { nodes: route, exit });
        }
        break;
      }
      if (route.length === 3) {
        break;
      }
      seen.add(current.element.id);
      route.push(current);
      exit = edges[0] ?? null;
      if (!exit) {
        routes.set(id, { nodes: route, exit: null });
        break;
      }
      current = nodes.get(exit.to)!;
    }
  }
  return routes;
};

const getDisplayNames = (
  nodes: ProcessNode[],
  incoming: Map<string, Set<string>>,
) => {
  const sorted = [...nodes].sort(compareNodesByPosition);
  const byId = new Map(nodes.map((node) => [node.element.id, node]));
  const groups = new Map<string, ProcessNode[]>();
  for (const node of sorted) {
    const key = node.text.toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), node]);
  }
  const describe = (node: ProcessNode, depth = 0): string => {
    const group = groups.get(node.text.toLowerCase())!;
    if (group.length === 1) {
      return node.text;
    }
    const sources = [...(incoming.get(node.element.id) ?? [])]
      .map((id) => byId.get(id)!)
      .sort(compareNodesByPosition);
    if (depth >= 2 || !sources.length) {
      return `${node.text} (${group.indexOf(node) + 1})`;
    }
    const context = [
      ...new Set(sources.map((source) => describe(source, depth + 1))),
    ];
    return `${node.text} (nach ${context.join(" / ")})`;
  };
  // Reserve literal names too, so generated qualifiers cannot collide with one.
  const reserved = new Set(nodes.map((node) => node.text.toLowerCase()));
  const used = new Set<string>();
  return new Map(
    sorted.map((node) => {
      const base = describe(node);
      let name = base;
      let suffix = 1;
      while (
        used.has(name.toLowerCase()) ||
        (name !== node.text && reserved.has(name.toLowerCase()))
      ) {
        name = `${base} (${suffix++})`;
      }
      used.add(name.toLowerCase());
      return [node.element.id, name];
    }),
  );
};

const getUnrotatedElementCenterX = (
  element: ExcalidrawElement,
  frame: ExcalidrawElement,
) => {
  const elementCenter = {
    x: element.x + element.width / 2,
    y: element.y + element.height / 2,
  };
  const frameCenter = {
    x: frame.x + frame.width / 2,
    y: frame.y + frame.height / 2,
  };
  const angle = -(frame.angle || 0);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = elementCenter.x - frameCenter.x;
  const dy = elementCenter.y - frameCenter.y;

  return frameCenter.x + dx * cos - dy * sin;
};

const getSwimlaneNodeLaneIndex = (
  node: ProcessNode,
  swimlane: ExcalidrawSwimlaneElement,
) => {
  const laneCount = getSwimlaneLaneCount(swimlane);

  if (swimlane.width <= 0 || laneCount <= 1) {
    return 0;
  }

  const laneWidth = swimlane.width / laneCount;
  const centerX = getUnrotatedElementCenterX(node.element, swimlane);
  const relativeX = Math.min(
    Math.max(centerX - swimlane.x, 0),
    Math.max(swimlane.width - Number.EPSILON, 0),
  );

  return Math.min(laneCount - 1, Math.floor(relativeX / laneWidth));
};

const getSwimlaneLabelTitles = (elements: readonly ExcalidrawElement[]) => {
  const titles = new Map<string, Map<number, string>>();

  for (const element of elements) {
    if (!isSwimlaneLabelElement(element) || !element.frameId) {
      continue;
    }

    const laneIndex = getSwimlaneLabelLaneIndex(element);
    const title = normalizeInlineText(
      element.originalText || element.text || "",
    );

    if (laneIndex === null || !title) {
      continue;
    }

    const swimlaneTitles = titles.get(element.frameId) ?? new Map();

    if (!swimlaneTitles.has(laneIndex)) {
      swimlaneTitles.set(laneIndex, title);
    }

    titles.set(element.frameId, swimlaneTitles);
  }

  return titles;
};

const isGeneratedProcessMarkdownText = (text: string) =>
  /^# Prozess:\s/.test(text);

const getFreeTextBlocks = (elements: readonly ExcalidrawElement[]) => {
  return elements
    .filter(
      (element): element is ExcalidrawTextElement =>
        isTextElement(element) &&
        !element.containerId &&
        !isSwimlaneLabelElement(element),
    )
    .map((element) => ({
      element,
      text: normalizeBlockText(element.originalText || element.text || ""),
    }))
    .filter(
      (textBlock) =>
        textBlock.text && !isGeneratedProcessMarkdownText(textBlock.text),
    )
    .sort((first, second) =>
      compareElementsByPosition(first.element, second.element),
    );
};

const getSwimlaneSection = (
  node: ProcessNode,
  swimlane: ExcalidrawSwimlaneElement,
  swimlaneLabelTitles: Map<string, Map<number, string>>,
): ProcessSection => {
  const laneIndex = getSwimlaneNodeLaneIndex(node, swimlane);
  const title =
    swimlaneLabelTitles.get(swimlane.id)?.get(laneIndex) ??
    `Lane ${laneIndex + 1}`;

  return {
    id: `${swimlane.id}:${laneIndex}`,
    title,
  };
};

const getNodeSection = (
  node: ProcessNode,
  elementsMap: ElementsMap,
  swimlaneLabelTitles: Map<string, Map<number, string>>,
  frames: Map<string, MarkdownFrame>,
): ProcessSection | null => {
  if (!node.element.frameId) {
    return null;
  }

  const frame = elementsMap.get(node.element.frameId) ?? null;

  if (isFrameElement(frame)) {
    return { id: frame.id, title: frames.get(frame.id)!.title };
  }

  if (isSwimlaneElement(frame)) {
    return getSwimlaneSection(node, frame, swimlaneLabelTitles);
  }

  return null;
};

const ensureBlankLine = (lines: string[]) => {
  if (lines[lines.length - 1] !== "") {
    lines.push("");
  }
};

const emitTextBlock = (lines: string[], textBlock: ProcessTextBlock) => {
  ensureBlankLine(lines);
  lines.push(...textBlock.text.split("\n"));
};

export const exportProcessDiagramToMarkdown = ({
  elements,
  processName,
}: {
  elements: readonly ExcalidrawElement[];
  processName?: string | null;
}) => {
  const nonDeletedElements = elements.filter((element) => !element.isDeleted);
  const elementsMap: ElementsMap = new Map(
    nonDeletedElements.map((element) => [element.id, element]),
  );

  const nodes = nonDeletedElements
    .filter(isFlowchartNodeElement)
    .map((node) => {
      const originalText = getElementText(node, elementsMap);
      const textNodeId = getExplicitNodeIdFromText(originalText);

      return {
        element: node,
        text: textNodeId?.text ?? (originalText || "Unbenannter Schritt"),
      };
    });

  const nodeElementIds = new Set(nodes.map((node) => node.element.id));

  const edges = nonDeletedElements.reduce<ProcessEdge[]>((acc, element) => {
    if (
      !isArrowElement(element) ||
      !element.startBinding ||
      !element.endBinding ||
      !nodeElementIds.has(element.startBinding.elementId) ||
      !nodeElementIds.has(element.endBinding.elementId)
    ) {
      return acc;
    }

    acc.push({
      element,
      from: element.startBinding.elementId,
      label: getElementText(element, elementsMap) || null,
      to: element.endBinding.elementId,
    });

    return acc;
  }, []);

  const { flowStartNodeIds, orderedNodes } = getOrderedNodes(nodes, edges);
  const nodeByElementId = new Map(
    orderedNodes.map((node) => [node.element.id, node]),
  );
  const outgoingEdges = getOutgoingEdges(edges);
  const { entryIds, sharedIds, multipleEntryIds, incoming } = getRouteLayout(
    nodes,
    edges,
  );
  const shortRoutes = getShortSharedRoutes(
    sharedIds,
    nodeByElementId,
    outgoingEdges,
  );
  // A short run may end at a decision which previously lived inside that run.
  // Give that continuation its own definition before emitting any references.
  for (const route of shortRoutes.values()) {
    if (route.exit) {
      sharedIds.add(route.exit.to);
    }
  }
  const displayNames = getDisplayNames(nodes, incoming);
  const frames = new Map<string, MarkdownFrame>(
    nonDeletedElements
      .filter(isFrameElement)
      .sort(compareElementsByPosition)
      .map((frame, index) => [
        frame.id,
        {
          frame,
          title: normalizeInlineText(frame.name || "") || `Frame ${index + 1}`,
          steps: [],
        },
      ]),
  );
  for (const { element } of orderedNodes) {
    if (element.frameId) {
      frames
        .get(element.frameId)
        ?.steps.push({ element, name: displayNames.get(element.id)! });
    }
  }
  const swimlaneLabelTitles = getSwimlaneLabelTitles(nonDeletedElements);
  const freeTextBlocks = getFreeTextBlocks(nonDeletedElements);
  const emittedSectionIds = new Set<string>();
  const emittedNodeIds = new Set<string>();
  let nextTextBlockIndex = 0;

  const lines = [
    `# Prozess: ${
      normalizeInlineText(processName || "") || DEFAULT_PROCESS_NAME
    }`,
    "",
  ];

  const emitNode = (node: ProcessNode, depth: number) => {
    const indent = "  ".repeat(depth);
    const section = getNodeSection(
      node,
      elementsMap,
      swimlaneLabelTitles,
      frames,
    );
    if (section && !emittedSectionIds.has(section.id)) {
      if (depth === 0) {
        ensureBlankLine(lines);
        lines.push(`# ${section.title}`);
      } else {
        lines.push(`${indent}- **${section.title}**`);
      }
      emittedSectionIds.add(section.id);
    }
    lines.push(`${indent}- ${displayNames.get(node.element.id)}`);
    emittedNodeIds.add(node.element.id);
  };

  // Expand one route at a time. References end routes that join an already
  // emitted node; only nodes on the active route are described as a return.
  type Task =
    | { type: "node"; node: ProcessNode; depth: number }
    | { type: "leave"; nodeId: string }
    | { type: "edge"; edge: ProcessEdge; depth: number; label: string | null };
  const activeNodeIds = new Set<string>();

  // Finish all entry routes before defining shared continuations at top level.
  const order = new Map(
    orderedNodes.map((node, index) => [node.element.id, index]),
  );
  const components = getConnectedNodeComponents(nodes, edges)
    .map((component) =>
      component.sort(
        (a, b) => order.get(a.element.id)! - order.get(b.element.id)!,
      ),
    )
    .sort((a, b) => order.get(a[0].element.id)! - order.get(b[0].element.id)!);
  const roots = components.flatMap((component) => [
    ...component.filter((node) => entryIds.has(node.element.id)),
    ...component.filter((node) => sharedIds.has(node.element.id)),
    ...component,
  ]);
  for (const root of roots) {
    if (emittedNodeIds.has(root.element.id)) {
      continue;
    }

    if (flowStartNodeIds.has(root.element.id)) {
      while (
        nextTextBlockIndex < freeTextBlocks.length &&
        compareElementsByPosition(
          freeTextBlocks[nextTextBlockIndex].element,
          root.element,
        ) <= 0
      ) {
        emitTextBlock(lines, freeTextBlocks[nextTextBlockIndex++]);
      }
    }
    ensureBlankLine(lines);
    if (sharedIds.has(root.element.id)) {
      lines.push(`## ${displayNames.get(root.element.id)}`, "");
    } else if (multipleEntryIds.has(root.element.id)) {
      lines.push(`## Einstieg: ${displayNames.get(root.element.id)}`, "");
    }
    const tasks: Task[] = [{ type: "node", node: root, depth: 0 }];

    while (tasks.length) {
      const task = tasks.pop()!;
      if (task.type === "leave") {
        activeNodeIds.delete(task.nodeId);
        continue;
      }
      const indent = "  ".repeat(task.depth);
      if (task.type === "edge") {
        const target = nodeByElementId.get(task.edge.to)!;
        const shortRoute = shortRoutes.get(task.edge.to);
        if (shortRoute && !activeNodeIds.has(task.edge.to)) {
          let depth = task.depth;
          if (task.label) {
            lines.push(`${indent}- ${task.label}:`);
            depth++;
          }
          for (const [index, node] of shortRoute.nodes.entries()) {
            emitNode(node, depth);
            const edge = (outgoingEdges.get(node.element.id) ?? [])[0];
            if (edge?.label && index < shortRoute.nodes.length - 1) {
              lines.push(`${"  ".repeat(depth + 1)}- ${edge.label}:`);
              depth += 2;
            }
          }
          if (shortRoute.exit) {
            const edge = shortRoute.exit;
            const direction = activeNodeIds.has(edge.to)
              ? "zurück zu"
              : "weiter mit";
            lines.push(
              `${"  ".repeat(depth + (edge.label ? 1 : 0))}- ${
                edge.label ? `${edge.label}: ` : ""
              }${direction} "${displayNames.get(edge.to)}"`,
            );
          }
          continue;
        }
        if (emittedNodeIds.has(task.edge.to) || sharedIds.has(task.edge.to)) {
          const direction = activeNodeIds.has(task.edge.to)
            ? "zurück zu"
            : "weiter mit";
          lines.push(
            `${indent}- ${
              task.label ? `${task.label}: ` : ""
            }${direction} "${displayNames.get(target.element.id)}"`,
          );
        } else {
          if (task.label) {
            lines.push(`${indent}- ${task.label}:`);
          }
          tasks.push({
            type: "node",
            node: target,
            depth: task.depth + (task.label ? 1 : 0),
          });
        }
        continue;
      }

      const { node, depth } = task;
      emitNode(node, depth);
      activeNodeIds.add(node.element.id);
      tasks.push({ type: "leave", nodeId: node.element.id });

      const outgoing = getSortedOutgoingEdges(
        outgoingEdges.get(node.element.id) ?? [],
        nodeByElementId,
      );
      for (let i = outgoing.length - 1; i >= 0; i--) {
        const edge = outgoing[i];
        tasks.push({
          type: "edge",
          edge,
          depth: depth + (outgoing.length > 1 || edge.label ? 1 : 0),
          label:
            outgoing.length > 1
              ? edge.label ?? "Verbindung ohne Beschriftung"
              : edge.label,
        });
      }
    }
  }

  while (nextTextBlockIndex < freeTextBlocks.length) {
    emitTextBlock(lines, freeTextBlocks[nextTextBlockIndex]);
    nextTextBlockIndex++;
  }

  if (frames.size) {
    ensureBlankLine(lines);
    lines.push("## Frame-Übersicht");
    for (const frame of frames.values()) {
      lines.push("", ...frameMarkdown(frame));
    }
  }
  return lines.join("\n");
};
