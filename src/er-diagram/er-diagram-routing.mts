import type {
  ErGraphCard,
  ErGraphLink,
  ErGridCard,
  ErLinkLane,
  ErLinkPlan,
  ErLinkPort,
  ErLinkRoute,
  ErRoutedLink,
} from './er-diagram-interfaces.js';

export const CARD_WIDTH = 280;
export const HEADER_HEIGHT = 36;
export const COLUMN_HEIGHT = 24;
const COLUMN_GAP = 120;
const ROW_GAP = 108;
const PADDING = 48;
const LANE_SPACING = 12;
const LANE_MARGIN = 18;
const PORT_SPREAD = 20;

type Lane = { start: number; end: number }[];

/**
 * Routes links through the aisles between cards. Cards on different rows can share a vertical aisle.
 * A link from the first to the third column detours around the middle card.
 */
export function routeErDiagram(grid: Map<string, ErGridCard>, links: ErGraphLink[], columns: number) {
  const rowHeights: number[] = [];
  for (const card of grid.values()) {
    const height = HEADER_HEIGHT + card.columns.length * COLUMN_HEIGHT;
    rowHeights[card.row] = Math.max(rowHeights[card.row] ?? 0, height);
  }

  const vertical = Array.from({ length: columns + 1 }, (): Lane[] => []);
  const horizontal = Array.from({ length: rowHeights.length + 1 }, (): Lane[] => []);
  const plans = planErLinks(grid, links, vertical.length);
  const routes = plans.map((plan): ErLinkRoute => {
    const { from, to } = plan;
    const fromRow = from.card.row;
    const toRow = to.card.row;
    const fromPosition = fromRow + from.offset / rowHeights[fromRow];
    const toPosition = toRow + to.offset / rowHeights[toRow];

    if (from.aisle === to.aisle) {
      return { ...plan, start: reserveLane(vertical, from.aisle, fromPosition, toPosition) };
    }

    const acrossAisle = fromRow === toRow
      ? (horizontal[fromRow].length <= horizontal[fromRow + 1].length ? fromRow : fromRow + 1)
      : Math.ceil((fromRow + toRow) / 2);

    return {
      ...plan,
      start: reserveLane(vertical, from.aisle, fromPosition, acrossAisle),
      detour: {
        across: reserveLane(horizontal, acrossAisle, from.aisle, to.aisle),
        end: reserveLane(vertical, to.aisle, acrossAisle, toPosition),
      },
    };
  });

  const x = layoutAxis(Array<number>(columns).fill(CARD_WIDTH), vertical, COLUMN_GAP);
  const y = layoutAxis(rowHeights, horizontal, ROW_GAP);
  const cards = new Map<string, ErGraphCard>();
  for (const [id, card] of grid) {
    cards.set(id, { ...card, x: x.cards[card.column], y: y.cards[card.row] });
  }

  const routedLinks = routes.map(({ link, from, to, start, detour }): ErRoutedLink => {
    const fromX = x.cards[from.card.column] + (from.aisle === from.card.column ? 0 : CARD_WIDTH);
    const toX = x.cards[to.card.column] + (to.aisle === to.card.column ? 0 : CARD_WIDTH);
    const fromY = y.cards[from.card.row] + from.offset;
    const toY = y.cards[to.card.row] + to.offset;
    const firstX = x.lanes[start.aisle][start.lane];
    let path = `M${fromX} ${fromY} H${firstX}`;

    if (detour) {
      const { across, end } = detour;
      path += ` V${y.lanes[across.aisle][across.lane]} H${x.lanes[end.aisle][end.lane]}`;
    }
    return { ...link, fromX, fromY, path: `${path} V${toY} H${toX}` };
  });

  return { cards, links: routedLinks, width: x.size, height: y.size };
}

function planErLinks(grid: Map<string, ErGridCard>, links: ErGraphLink[], aisleCount: number): ErLinkPlan[] {
  const useCount = Array<number>(aisleCount).fill(0);
  const ports: ErLinkPort[] = [];
  const plans = links.map(link => {
    const source = grid.get(link.source)!;
    const target = grid.get(link.target)!;
    const { columns, referencedColumns } = link.key;
    const [fromAisle, toAisle] = selectAisles(source.column, target.column, useCount);
    const from = { card: source, aisle: fromAisle, offset: columnCenter(source, columns[0]) };
    const to = { card: target, aisle: toAisle, offset: columnCenter(target, referencedColumns[0]) };
    ports.push(from, to);
    useCount[fromAisle]++;
    if (fromAisle !== toAisle) useCount[toAisle]++;
    return { link, from, to };
  });

  spreadPorts(ports);
  return plans;
}

function selectAisles(source: number, target: number, useCount: number[]): [number, number] {
  if (source < target) return [source + 1, target];
  if (source > target) return [source, target + 1];

  const aisle = useCount[source] < useCount[source + 1] ? source : source + 1;
  return [aisle, aisle];
}

function columnCenter(card: ErGridCard, name: string): number {
  const index = card.columns.findIndex(column => column.name === name);
  if (index < 0) return HEADER_HEIGHT / 2;

  return HEADER_HEIGHT + (index + 0.5) * COLUMN_HEIGHT;
}

/** Spreads arrows that land on the same column across the height of that row. */
function spreadPorts(ports: ErLinkPort[]): void {
  const groups = new Map<string, ErLinkPort[]>();
  for (const port of ports) {
    const key = JSON.stringify([port.card.id, port.aisle, port.offset]);
    const group = groups.get(key);
    if (group) group.push(port);
    else groups.set(key, [port]);
  }

  for (const group of groups.values()) {
    if (group.length < 2) continue;

    const middle = (group.length - 1) / 2;
    const spacing = Math.min(7, PORT_SPREAD / (group.length - 1));
    for (const [index, port] of group.entries()) port.offset += (index - middle) * spacing;
  }
}

/** Lets links reuse a lane when their segments leave a gap between them. */
function reserveLane(aisles: Lane[][], aisle: number, a: number, b: number): ErLinkLane {
  const start = Math.min(a, b);
  const end = Math.max(a, b);
  const lanes = aisles[aisle];
  const lane = lanes.findIndex(segments => segments.every(segment => end < segment.start || start > segment.end));
  if (lane !== -1) {
    lanes[lane].push({ start, end });
    return { aisle, lane };
  }

  lanes.push([{ start, end }]);
  return { aisle, lane: lanes.length - 1 };
}

function layoutAxis(cardSizes: number[], aisles: Lane[][], minGap: number) {
  const cards: number[] = [];
  const lanes: number[][] = [];
  let size = 0;

  for (const [index, aisle] of aisles.entries()) {
    const minimum = index === 0 || index === cardSizes.length ? PADDING : minGap;
    const laneSpan = Math.max(0, aisle.length - 1) * LANE_SPACING;
    const gap = Math.max(minimum, laneSpan + 2 * LANE_MARGIN);
    const first = size + (gap - laneSpan) / 2;
    lanes.push(aisle.map((_, lane) => first + lane * LANE_SPACING));
    size += gap;

    if (index === cardSizes.length) continue;

    cards.push(size);
    size += cardSizes[index];
  }

  return { cards, lanes, size };
}
