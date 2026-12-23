import type { ErGraphLink, ErGraphNode, ErGridCard, ErTable } from './er-diagram-interfaces.js';
import { routeErDiagram } from './er-diagram-routing.mjs';

const MAX_COLUMNS = 3;

/**
 * Give each referenced table outside the diagram a card with just the referenced columns.
 */
export function layoutErDiagram(database: string, tables: ErTable[]) {
  const nodes = new Map<string, ErGraphNode>(tables.map(table => {
    const id = tableId(database, table.name);
    return [id, { ...table, id, reference: false }];
  }));
  const links: ErGraphLink[] = [];
  const neighbors = new Map<string, Set<string>>();

  for (const table of tables) {
    const source = tableId(database, table.name);
    for (const key of table.foreignKeys) {
      const { referencedDatabase, referencedTable, referencedColumns } = key;
      const target = tableId(referencedDatabase, referencedTable);
      let node = nodes.get(target);
      if (!node) {
        const name = referencedDatabase === database ? referencedTable : `${referencedDatabase}.${referencedTable}`;
        node = { id: target, name, reference: true, columns: [], foreignKeys: [] };
        nodes.set(target, node);
      }
      if (node.reference) {
        for (const name of referencedColumns) {
          if (!node.columns.some(column => column.name === name)) node.columns.push({ name, type: '', primary: false });
        }
      }
      links.push({ source, target, key });
      addNeighbor(neighbors, source, target);
      addNeighbor(neighbors, target, source);
    }
  }

  const ordered = orderNodes(nodes, neighbors);
  const columns = Math.min(MAX_COLUMNS, ordered.length);
  const cards = new Map<string, ErGridCard>(ordered.map((node, index) => [node.id, {
    ...node,
    row: Math.floor(index / columns),
    column: index % columns,
  }]));

  return routeErDiagram(cards, links, columns);
}

/**
 * Keep database and table names separate. Joining `a.b` and `c` gives the same name as joining `a` and `b.c`.
 */
function tableId(database: string, table: string): string {
  return JSON.stringify([database, table]);
}

function addNeighbor(neighbors: Map<string, Set<string>>, source: string, target: string): void {
  const adjacent = neighbors.get(source);
  if (adjacent) adjacent.add(target);
  else neighbors.set(source, new Set([target]));
}

/**
 * Keep related tables together. Put tables with no links at the end.
 */
function orderNodes(nodes: Map<string, ErGraphNode>, neighbors: Map<string, Set<string>>): ErGraphNode[] {
  const ordered: ErGraphNode[] = [];
  const visited = new Set<string>();

  for (const [id] of [...neighbors].sort((a, b) => a[1].size - b[1].size)) {
    if (visited.has(id)) continue;

    const group = [id];
    visited.add(id);
    for (const current of group) {
      ordered.push(nodes.get(current)!);
      for (const neighbor of neighbors.get(current) ?? []) {
        if (visited.has(neighbor)) continue;

        visited.add(neighbor);
        group.push(neighbor);
      }
    }
  }

  for (const [id, node] of nodes) {
    if (!visited.has(id)) ordered.push(node);
  }
  return ordered;
}

