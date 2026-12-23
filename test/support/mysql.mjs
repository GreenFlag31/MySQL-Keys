import assert from 'node:assert/strict';
import { createTablesSession } from '../../out/tables/tables-service.js';

export function openTablesSession(responses, { isReadOnly = () => false, preparedFields = [] } = {}) {
  const statements = [];
  const transactions = [];

  const connection = {
    async execute(statement, values) {
      statements.push(typeof statement === 'string' ? { sql: statement, values } : statement);
      const response = responses.shift();
      assert.ok(response, 'Unexpected MySQL execute call');
      return response;
    },
    async query(sql) {
      statements.push({ sql });
    },
    async prepare() {
      return { statement: { columns: preparedFields }, async close() {} };
    },
    async beginTransaction() {},
    async commit() {
      transactions.push('commit');
    },
    async rollback() {
      transactions.push('rollback');
    },
  };

  return { send: createTablesSession(connection, isReadOnly), statements, transactions };
}
