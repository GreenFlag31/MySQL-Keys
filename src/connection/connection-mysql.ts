import { createConnection } from "mysql2/promise";
import type { ConnectionCredentials } from "./connection-interfaces";

export function connectToMysql({
  host,
  user,
  password,
  database,
  port,
}: ConnectionCredentials) {
  const local = ["localhost", "127.0.0.1", "::1"].includes(host.toLowerCase());

  return createConnection({
    host,
    user,
    password,
    database: database || undefined,
    port,
    connectTimeout: 8_000,
    supportBigNumbers: true,
    bigNumberStrings: true,
    dateStrings: true,
    // Sans TLS, seul un serveur en local peut fournir sa clé d’authentification.
    allowPublicKeyRetrieval: local,
    ssl: local ? undefined : { rejectUnauthorized: true, verifyIdentity: true },
  });
}

export function connectionError(error: unknown): string {
  const code =
    error instanceof Error && "code" in error ? error.code : undefined;

  switch (code) {
    case "ER_ACCESS_DENIED_ERROR":
      return "Access denied. Check your username and password.";
    case "ER_DBACCESS_DENIED_ERROR":
      return "This MySQL account cannot access the database.";
    case "ER_BAD_DB_ERROR":
      return "The database was not found on this server.";
    case "ER_SECURE_TRANSPORT_REQUIRED":
      return "The server requires a TLS connection.";
    case "HANDSHAKE_NO_SSL_SUPPORT":
      return "The remote server must support TLS.";
    case "HANDSHAKE_SSL_ERROR":
      return "TLS connection failed. Check the server name and certificate.";
    case "ETIMEDOUT":
      return "The MySQL server did not respond in time.";
    case "ENOTFOUND":
    case "EAI_AGAIN":
      return "The server name could not be resolved.";
    case "ECONNREFUSED":
    case "EHOSTUNREACH":
    case "ENETUNREACH":
      return "Could not reach the MySQL server. Check the host and port.";
    default:
      // Les messages du serveur peuvent contenir des informations de connexion.
      return "The MySQL connection failed. Check the server settings.";
  }
}
