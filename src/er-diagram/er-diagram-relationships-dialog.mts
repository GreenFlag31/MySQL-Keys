/// <reference lib="dom" />

import type { ErForeignKey, ErGraphCard, ErGraphLink } from './er-diagram-interfaces.js';

export function initializeRelationshipsDialog(dialog: HTMLDialogElement) {
  const title = dialog.querySelector('#er-relationships-table')!;
  const empty = dialog.querySelector<HTMLElement>('#er-relationships-empty')!;
  const table = dialog.querySelector('table')!;
  const rows = table.tBodies[0];

  return {
    show(card: ErGraphCard, links: ErGraphLink[], cards: ReadonlyMap<string, ErGraphCard>): void {
      title.textContent = card.name;
      empty.hidden = links.length > 0;
      table.hidden = links.length === 0;
      rows.replaceChildren();

      for (const { source, target, key } of links) {
        const from = cards.get(source)!;
        const to = cards.get(target)!;
        const row = rows.insertRow();
        // Une auto-référence se lit du parent vers ses enfants, par exemple category → category.parent_id.
        const outgoing = card.id === source && source !== target;
        renderRelationship(row, from, to, key, outgoing);

        const foreignKey = row.insertCell();
        const columns = document.createElement('div');
        columns.className = 'er-relationship-columns';
        columns.append(
          code(`${from.name} (${key.columns.join(', ')})`),
          ' → ',
          code(`${to.name} (${key.referencedColumns.join(', ')})`),
        );
        foreignKey.append(code(key.name), columns);
      }

      dialog.showModal();
    },
    close(): void {
      dialog.close();
    },
  };
}

function renderRelationship(
  row: HTMLTableRowElement,
  source: ErGraphCard,
  target: ErGraphCard,
  key: ErForeignKey,
  outgoing: boolean,
): void {
  const relationship = row.insertCell();
  const cardinality = row.insertCell();
  if (!key.cardinality) {
    relationship.append('Rows in ', code(source.name), ' reference rows in ', code(target.name), '.');
    cardinality.textContent = 'Unknown';
    return;
  }

  const oneToOne = key.cardinality === '1:1';
  const sourceLimit = oneToOne ? '1' : 'N';
  const badge = document.createElement('span');
  badge.className = 'badge';
  badge.dataset.variant = 'secondary';
  badge.textContent = outgoing ? `${sourceLimit} - 1` : `1 - ${sourceLimit}`;
  cardinality.append(badge);

  if (outgoing) {
    // Pour une clé composite, une seule colonne nullable suffit à rendre la relation facultative.
    const required = key.columns.every(name => source.columns.some(column => column.name === name && column.nullable === false));
    const quantity = required ? 'exactly one row' : 'at most one row';
    relationship.append('Each row in ', code(source.name), ` references ${quantity} in `, code(target.name), '.');
    return;
  }

  const quantity = oneToOne ? 'at most one related row' : 'many related rows';
  relationship.append('One row in ', code(target.name), ` can have ${quantity} in `, code(source.name), '.');
}

function code(text: string): HTMLElement {
  const element = document.createElement('code');
  element.textContent = text;
  return element;
}
