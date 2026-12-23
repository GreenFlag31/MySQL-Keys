import type { RowDataPacket } from 'mysql2/promise';
import type { output } from 'zod';
import type { DatabaseFavoriteSaved, TableForeignKey, TablesReply } from '../tables/tables-interfaces';
import type { erDiagramRequestSchema, openErDiagramSchema } from './er-diagram-validation';

export type OpenErDiagramRequest = output<typeof openErDiagramSchema>;
export type ErDiagramRequest = output<typeof erDiagramRequestSchema>;
export type ErDiagramReply =
  | Extract<TablesReply, { type: 'databases-loaded' | 'er-diagram-loaded' | 'tables-error' }>
  | DatabaseFavoriteSaved
  | { type: 'er-diagram-opened'; database: string; favoriteDatabases: string[] };

export interface ErColumn {
  name: string;
  type: string;
  primary: boolean;
}

export interface ErTable {
  name: string;
  columns: ErColumn[];
  foreignKeys: TableForeignKey[];
}

export interface ErColumnRow extends RowDataPacket, Omit<ErColumn, 'primary'> {
  tableName: string;
  primaryPosition: number | null;
}

export interface ErGraphNode extends ErTable {
  id: string;
  reference: boolean;
}

export interface ErGraphCard extends ErGraphNode {
  x: number;
  y: number;
}

export interface ErGraphLink {
  source: string;
  target: string;
  key: TableForeignKey;
}

export interface ErGridCard extends ErGraphNode {
  row: number;
  column: number;
}

export interface ErLinkPort {
  card: ErGridCard;
  aisle: number;
  offset: number;
}

export interface ErLinkLane {
  aisle: number;
  lane: number;
}

export interface ErLinkPlan {
  link: ErGraphLink;
  from: ErLinkPort;
  to: ErLinkPort;
}

export interface ErLinkRoute extends ErLinkPlan {
  start: ErLinkLane;
  detour?: { across: ErLinkLane; end: ErLinkLane };
}

export interface ErRoutedLink extends ErGraphLink {
  fromX: number;
  fromY: number;
  path: string;
}
