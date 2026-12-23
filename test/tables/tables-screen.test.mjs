import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { openTablesSession } from '../support/mysql.mjs';

describe('Tables screen', () => {
  it('should create a table in the selected database when the statement omits the database name', async () => {
    const { send, statements } = openTablesSession([]);
    const sql = 'CREATE TABLE invoices (id INT PRIMARY KEY)';

    const reply = await send({ type: 'create-table', requestId: 1, database: 'sales.eu', sql });

    assert.deepEqual(reply, { type: 'schema-created', requestId: 1 });
    assert.deepEqual(statements.map(({ sql: statement }) => statement), ['USE `sales.eu`', sql]);
  });

  it('should delete the selected view as a view in its own database', async () => {
    const database = 'sales.eu';
    const rows = [{ name: 'order summary', type: 'VIEW', rowCount: null, sizeBytes: null }];
    const { send, statements } = openTablesSession([[rows]]);

    const catalog = await send({ type: 'list-tables', requestId: 1, database });
    assert.equal(catalog.type, 'tables-loaded');
    const [selected] = catalog.tables;

    const reply = await send({
      type: 'delete-table', requestId: 2, database, table: selected.name, kind: selected.kind,
    });

    assert.deepEqual(reply, { type: 'table-deleted', requestId: 2 });
    assert.deepEqual(statements.slice(1).map(({ sql }) => sql), ['DROP VIEW `sales.eu`.`order summary`']);
  });
});
