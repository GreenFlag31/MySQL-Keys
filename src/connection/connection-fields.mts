/// <reference lib="dom" />

import type { ConnectionDetails } from './connection-interfaces.js';

export function readConnectionDetails(values: FormData): ConnectionDetails {
  return {
    label: String(values.get('label') ?? ''),
    environment: values.get('environment') as ConnectionDetails['environment'],
    host: String(values.get('host') ?? ''),
    port: Number(values.get('port')),
    user: String(values.get('user') ?? ''),
    database: String(values.get('database') ?? ''),
  };
}
