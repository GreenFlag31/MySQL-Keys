import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { layoutErDiagram } from '../../out/er-diagram/er-diagram-layout.mjs';
import { openTablesSession } from '../support/mysql.mjs';

describe('ER Diagram screen', () => {
  it('should distinguish one-to-one and one-to-many relationships to the same external table', async () => {
    const database = 'logistics';
    const keyColumns = ['tenant_id', 'order_id'];
    const sources = ['billing', 'shipments'];
    const shipmentKey = [...keyColumns, 'shipment_id'];
    const columns = sources.flatMap(tableName => keyColumns.map(name => ({
      tableName, name, type: 'int', nullable: 'NO', primaryPosition: null,
    })));
    columns.push({ tableName: 'shipments', name: 'shipment_id', type: 'int', nullable: 'NO', primaryPosition: null });
    const foreignKeys = sources.flatMap(tableName => keyColumns.map(columnName => ({
      tableName,
      columnName,
      name: `${tableName}_order`,
      referencedDatabase: 'sales',
      referencedTable: 'orders',
      referencedColumn: columnName,
    })));
    // Pour shipments, l’index unique contient aussi shipment_id, donc plusieurs lignes peuvent viser une commande.
    const uniqueIndexes = [
      { databaseName: 'sales', tableName: 'orders', indexName: 'PRIMARY', names: keyColumns },
      { databaseName: database, tableName: 'billing', indexName: 'order_unique', names: keyColumns },
      { databaseName: database, tableName: 'shipments', indexName: 'shipment_unique', names: shipmentKey },
    ].flatMap(({ names, ...index }) => names.map(columnName => ({ ...index, columnName })));
    const { send } = openTablesSession([[columns], [foreignKeys], [uniqueIndexes]]);

    const reply = await send({ type: 'load-er-diagram', requestId: 1, database });
    assert.equal(reply.type, 'er-diagram-loaded');

    const { cards, links } = layoutErDiagram(database, reply.tables);
    const references = [...cards.values()].filter(card => card.reference);
    assert.deepEqual(references.map(card => card.name), ['sales.orders']);
    assert.deepEqual(references[0].columns.map(({ name }) => name), keyColumns);
    assert.equal(links.length, sources.length);
    assert.ok(links.every(link => link.target === references[0].id));
    assert.deepEqual(Object.fromEntries(links.map(link => [cards.get(link.source).name, link.key.cardinality])), {
      billing: '1:1',
      shipments: '1:N',
    });
  });
});
