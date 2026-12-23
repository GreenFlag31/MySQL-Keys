import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { openTablesSession } from '../support/mysql.mjs';

const preview = {
  type: 'preview-table',
  requestId: 1,
  database: 'sales.eu',
  table: 'orders',
  page: 0,
  sql: '',
};

/**
 * The grid starts with `order`. The primary key starts with `tenant.id`.
 */
const columns = [
  { name: 'order', type: 'bigint unsigned', primaryPosition: 2 },
  { name: 'tenant.id', type: 'int', primaryPosition: 1 },
  { name: 'amount', type: 'decimal(10,2)', primaryPosition: null },
].map(column => ({ ...column, engine: 'InnoDB', nullable: 'NO', extra: '', defaultValue: null }));

const fields = columns.map(({ name }) => ({ name }));
const records = [
  ['9007199254740992', 7, '10.00'],
  ['9007199254740993', 7, '20.00'],
  ['9007199254740992', 8, '30.00'],
];

describe('Table Records screen', () => {
  it('should open the last page when the total fills it exactly', async () => {
    const lastPage = Array.from({ length: 50 }, (_, index) => [String(51 + index), 7, '10.00']);
    const { send, statements } = openTablesSession([[columns], [[{ totalRows: '100' }]], [lastPage, fields]]);

    const reply = await send({ ...preview, page: 'last' });

    assert.equal(reply.type, 'table-preview');
    assert.equal(reply.page, 1);
    assert.equal(reply.rows.length, 50);
    assert.equal(reply.hasNext, false);
    assert.equal(reply.tableTotalRows, '100');
    const pageQuery = statements.find(({ sql }) => sql.startsWith('SELECT * FROM'));
    assert.ok(pageQuery);
    assert.match(pageQuery.sql, /LIMIT \d+ OFFSET 50$/);
  });

  it('should delete only the selected records by their full composite keys', async () => {
    const { send, statements } = openTablesSession([[columns], [records, fields], [{}]]);
    assert.equal((await send(preview)).type, 'table-preview');

    const reply = await send({ type: 'delete-records', requestId: 2, rows: [1, 2] });

    const key = '`tenant.id` = ? AND `order` = CAST(? AS DECIMAL(20,0))';
    assert.deepEqual(reply, { type: 'records-deleted', requestId: 2 });
    assert.deepEqual(statements.filter(({ sql }) => sql.startsWith('DELETE')), [{
      sql: `DELETE FROM \`sales.eu\`.\`orders\` WHERE (${key}) OR (${key})`,
      values: [7, '9007199254740993', 8, '9007199254740992'],
    }]);
  });

  it('should reject a rounded update and save the corrected value on retry', async () => {
    const { send, statements, transactions } = openTablesSession([
      [columns], [records, fields],
      [[records[0]]], [{ warningStatus: 1 }],
      [[records[0]]], [{ warningStatus: 0 }],
    ]);
    assert.equal((await send(preview)).type, 'table-preview');

    const request = { type: 'edit-record', requestId: 2, row: 0, changes: [{ column: 2, value: '12.345' }] };
    const rejected = await send(request);
    assert.equal(rejected.type, 'tables-error');
    assert.match(rejected.text, /warning/);
    assert.deepEqual(transactions, ['rollback']);

    const saved = await send({ ...request, requestId: 3, changes: [{ column: 2, value: '12.35' }] });

    assert.deepEqual(saved, { type: 'record-saved', requestId: 3 });
    const update = statements.findLast(({ sql }) => sql.startsWith('UPDATE'));
    assert.ok(update);
    assert.match(update.sql, /SET `amount` = \? WHERE/);
    assert.deepEqual(update.values, ['12.35', 7, '9007199254740992']);
    assert.deepEqual(transactions, ['rollback', 'commit']);
  });

  it('should add a record with an explicit NULL and use defaults for omitted fields', async () => {
    const insertColumns = [
      { name: 'id', type: 'int', primaryPosition: 1, extra: 'auto_increment' },
      { name: 'amount', type: 'decimal(10,2)' },
      { name: 'note', type: 'varchar(100)', nullable: 'YES', defaultValue: 'Pending' },
      { name: 'status', type: 'varchar(20)', defaultValue: 'new' },
      { name: 'total', type: 'decimal(10,2)', extra: 'STORED GENERATED' },
    ].map(column => ({
      engine: 'InnoDB', nullable: 'NO', defaultValue: null, extra: '', primaryPosition: null, ...column,
    }));
    const { send, statements } = openTablesSession([
      [insertColumns], [[], insertColumns.map(({ name }) => ({ name }))], [{ warningStatus: 0 }],
    ]);

    const reply = await send(preview);
    assert.equal(reply.type, 'table-preview');
    assert.equal(reply.insertRestriction, '');
    assert.deepEqual(reply.insertColumns.map(({ name, optional, nullable }) => ({ name, optional, nullable })), [
      { name: 'id', optional: true, nullable: false },
      { name: 'amount', optional: false, nullable: false },
      { name: 'note', optional: true, nullable: true },
      { name: 'status', optional: true, nullable: false },
    ]);

    const saved = await send({
      type: 'insert-record',
      requestId: 2,
      values: [{ column: 1, value: '25.00' }, { column: 2, value: null }],
    });

    assert.deepEqual(saved, { type: 'record-saved', requestId: 2 });
    assert.deepEqual(statements.filter(({ sql }) => sql.startsWith('INSERT')), [{
      sql: 'INSERT INTO `sales.eu`.`orders` (`amount`, `note`) VALUES (?, ?)',
      values: ['25.00', null],
    }]);
  });

  it('should display query results from a join without allowing edits or deletions', async () => {
    const preparedFields = fields.map(({ name }) => ({
      name, orgName: name, schema: preview.database, orgTable: preview.table, table: 'o',
    }));
    const { send, statements } = openTablesSession(
      [[columns], [[records[0], records[0]], fields], [[{ totalRows: '3' }]]],
      { preparedFields },
    );

    const reply = await send({
      ...preview,
      sql: 'SELECT o.* FROM orders o JOIN invoices i ON i.order_id = o.`order`',
    });

    assert.equal(reply.type, 'table-preview');
    assert.equal(reply.rows.length, 2);
    assert.match(reply.rowWriteRestriction, /only source/);
    assert.ok(reply.columns.every(column => !column.editable));

    const statementCount = statements.length;
    const rejected = await send({ type: 'delete-records', requestId: 2, rows: [0] });
    assert.equal(rejected.type, 'tables-error');
    assert.match(rejected.text, /cannot be changed/);
    assert.equal(statements.length, statementCount);
  });

  it('should block a pending deletion when the environment becomes read-only', async () => {
    let readOnly = false;
    const { send, statements } = openTablesSession([[columns], [records, fields]], { isReadOnly: () => readOnly });
    assert.equal((await send(preview)).type, 'table-preview');
    const statementCount = statements.length;

    readOnly = true;
    const rejected = await send({ type: 'delete-records', requestId: 2, rows: [0] });

    assert.equal(rejected.type, 'tables-error');
    assert.match(rejected.text, /read-only/);
    assert.equal(statements.length, statementCount);
  });

  it('should request confirmation before executing a SQL mutation without an outer WHERE', async () => {
    const queries = [
      { operation: 'UPDATE', sql: "UPDATE orders SET note = 'WHERE id = 1' LIMIT 1;" },
      { operation: 'DELETE', sql: '/* WHERE id = 1 */ DELETE FROM orders ORDER BY id LIMIT 1;' },
      { operation: 'UPDATE', sql: 'WITH prices AS (SELECT amount FROM orders WHERE id = 1) UPDATE invoices SET amount = (SELECT amount FROM prices);' },
      { operation: 'UPDATE', sql: 'UPDATE orders SET orders.where = 1;' },
    ];

    for (const { operation, sql } of queries) {
      const { send, statements } = openTablesSession([[{ affectedRows: 1 }]]);
      const request = { ...preview, sql, mutation: 'check' };

      assert.deepEqual(await send(request), { type: 'record-query-confirmation-required', requestId: 1, operation });
      assert.deepEqual(statements, []);

      const reply = await send({ ...request, requestId: 2, mutation: 'confirmed' });

      assert.deepEqual(reply, { type: 'record-query-executed', requestId: 2, affectedRows: 1 });
      assert.deepEqual(statements.map(statement => statement.sql), ['USE `sales.eu`', sql]);
    }
  });

  it('should execute a SQL mutation with an outer WHERE on the first run', async () => {
    const { send, statements } = openTablesSession([[{ affectedRows: 2 }]]);
    const sql = 'delete from orders where 1 = 1';

    const reply = await send({ ...preview, sql, mutation: 'check' });

    assert.deepEqual(reply, { type: 'record-query-executed', requestId: 1, affectedRows: 2 });
    assert.deepEqual(statements.map(statement => statement.sql), ['USE `sales.eu`', sql]);
  });

  it('should reject a confirmed SQL mutation in a read-only environment', async () => {
    const { send, statements } = openTablesSession([], { isReadOnly: () => true });

    const reply = await send({ ...preview, sql: 'DELETE FROM orders', mutation: 'confirmed' });

    assert.equal(reply.type, 'tables-error');
    assert.match(reply.text, /read-only/);
    assert.deepEqual(statements, []);
  });
});
