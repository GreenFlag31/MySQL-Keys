/// <reference lib="dom" />

import type { TableForeignKey } from '../tables/tables-interfaces.js';
import type { ErGraphCard, ErGraphLink, ErTable } from './er-diagram-interfaces.js';
import { layoutErDiagram } from './er-diagram-layout.mjs';
import { CARD_WIDTH, COLUMN_HEIGHT, HEADER_HEIGHT } from './er-diagram-routing.mjs';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function renderErDiagram(
  viewport: HTMLElement,
  database: string,
  tables: ErTable[],
  showRelationships: (card: ErGraphCard, links: ErGraphLink[], cards: ReadonlyMap<string, ErGraphCard>) => void,
): number {
  const { cards, links, width, height } = layoutErDiagram(database, tables);
  const surface = document.createElement('div');
  surface.className = 'er-surface';
  surface.style.width = `${width}px`;
  surface.style.height = `${height}px`;
  surface.style.setProperty('--er-card-width', `${CARD_WIDTH}px`);
  surface.style.setProperty('--er-header-height', `${HEADER_HEIGHT}px`);
  surface.style.setProperty('--er-column-height', `${COLUMN_HEIGHT}px`);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.classList.add('er-links');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.innerHTML = `<defs><marker id="er-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse">
    <path d="M1 2 L7 4 L1 6" fill="none" stroke="var(--er-line)" stroke-width="1.25"/>
  </marker></defs>`;
  surface.append(svg);

  const linksByCard = new Map<string, { link: ErGraphLink; group: SVGGElement }[]>();
  for (const link of links) {
    const source = cards.get(link.source)!;
    const { fromX, fromY, path } = link;
    const group = document.createElementNS(SVG_NS, 'g');
    const title = document.createElementNS(SVG_NS, 'title');
    title.textContent = `${source.name} · ${describeReference(link.key)}`;

    const line = document.createElementNS(SVG_NS, 'path');
    line.setAttribute('d', path);
    line.setAttribute('marker-end', 'url(#er-arrow)');
    const hit = document.createElementNS(SVG_NS, 'path');
    hit.classList.add('er-link-hit');
    hit.setAttribute('d', path);

    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', String(fromX));
    dot.setAttribute('cy', String(fromY));
    dot.setAttribute('r', '2.5');
    group.append(title, hit, line, dot);
    svg.append(group);

    const relationship = { link, group };
    for (const id of new Set([link.source, link.target])) {
      const related = linksByCard.get(id);
      if (related) related.push(relationship);
      else linksByCard.set(id, [relationship]);
    }
  }

  let hoveredCard: string | undefined;
  let focusedCard: string | undefined;
  let highlightedCard: string | undefined;

  /**
   * Show the last hovered or focused card. Restore the other card when that interaction ends.
   */
  function highlightRelationships(cardId: string | undefined): void {
    if (cardId === highlightedCard) return;

    const previous = highlightedCard === undefined ? undefined : linksByCard.get(highlightedCard);
    const related = cardId === undefined ? undefined : linksByCard.get(cardId);
    for (const { group } of previous ?? []) group.classList.remove('er-highlighted');
    for (const { group } of related ?? []) group.classList.add('er-highlighted');
    surface.classList.toggle('er-inspecting', Boolean(related));
    highlightedCard = cardId;
  }

  for (const card of cards.values()) {
    const element = renderCard(card);
    const related = linksByCard.get(card.id);
    element.addEventListener('click', () => showRelationships(card, related?.map(({ link }) => link) ?? [], cards));
    element.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing) return;
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;

      event.preventDefault();
      if (!event.repeat) element.click();
    });
    element.addEventListener('mouseenter', () => {
      hoveredCard = card.id;
      highlightRelationships(hoveredCard);
    });
    element.addEventListener('mouseleave', () => {
      hoveredCard = undefined;
      highlightRelationships(focusedCard);
    });
    element.addEventListener('focus', () => {
      focusedCard = card.id;
      highlightRelationships(focusedCard);
    });
    element.addEventListener('blur', () => {
      focusedCard = undefined;
      highlightRelationships(hoveredCard);
    });
    surface.append(element);
  }

  viewport.replaceChildren(surface);
  return links.length;
}

function renderCard(card: ErGraphCard): HTMLElement {
  const element = document.createElement('article');
  element.className = 'er-card';
  element.tabIndex = -1;
  element.toggleAttribute('data-reference', card.reference);
  element.style.left = `${card.x}px`;
  element.style.top = `${card.y}px`;

  const header = document.createElement('header');
  const name = document.createElement('h2');
  name.textContent = card.name;
  name.title = card.name;
  header.append(name);
  if (card.reference) {
    const reference = document.createElement('span');
    reference.textContent = 'Reference';
    header.append(reference);
  }
  element.append(header);

  const references = new Map<string, string[]>();
  for (const key of card.foreignKeys) {
    const text = describeReference(key);
    for (const column of key.columns) {
      const descriptions = references.get(column);
      if (descriptions) descriptions.push(text);
      else references.set(column, [text]);
    }
  }

  const list = document.createElement('ul');
  for (const column of card.columns) {
    const row = document.createElement('li');
    const keys = document.createElement('span');
    keys.className = 'er-column-keys';
    if (column.primary) keys.append(renderKey('PK', 'Primary key', 'er-primary'));
    const descriptions = references.get(column.name);
    if (descriptions) keys.append(renderKey('FK', descriptions.join('\n'), 'er-foreign'));

    const label = document.createElement('span');
    label.textContent = column.name;
    label.title = descriptions?.join('\n') ?? column.name;
    const type = document.createElement('span');
    type.textContent = column.type;
    type.title = column.type;
    row.append(keys, label, type);
    list.append(row);
  }
  element.append(list);
  return element;
}

function renderKey(label: string, title: string, className: string): HTMLElement {
  const key = document.createElement('span');
  key.className = `er-key ${className}`;
  key.textContent = label;
  key.title = title;
  return key;
}

function describeReference(key: TableForeignKey): string {
  return `${key.name} · (${key.columns.join(', ')}) → ${key.referencedDatabase}.${key.referencedTable} (${key.referencedColumns.join(', ')})`;
}
