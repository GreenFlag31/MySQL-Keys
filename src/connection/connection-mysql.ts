import { readFile } from "node:fs/promises";
import { createConnection } from "mysql2/promise";
import type { ConnectionCredentials, MysqlSession, VerifySshHost } from "./connection-interfaces";
import { openSshTunnel } from "./connection-ssh";

/**
 * Requires verified TLS for remote hosts and limits authentication key retrieval to local connections without TLS.
 * Watches the SSH stream too, since MySQL2 can report a tunnel failure only to the query in progress.
 */
export async function connectToMysql(
  credentials: ConnectionCredentials,
  verifySshHost: VerifySshHost,
  onConnectionLost: () => void,
): Promise<MysqlSession> {
  const { host, user, password, database, port, sshTunnel, tls } = credentials;
  const local = ["localhost", "127.0.0.1", "::1"].includes(host.toLowerCase());
  const [ca, cert, key] = await Promise.all(
    [tls?.caPath, tls?.certPath, tls?.keyPath].map(path => path && readFile(path)),
  );
  const ssl = !local || tls ? { rejectUnauthorized: true, verifyIdentity: true, ca, cert, key } : undefined;
  const tunnel = sshTunnel && await openSshTunnel(sshTunnel, { host, port }, verifySshHost);

  try {
    const mysql = await createConnection({
      host,
      user,
      password,
      database: database || undefined,
      port,
      stream: tunnel?.stream,
      connectTimeout: 8_000,
      supportBigNumbers: true,
      bigNumberStrings: true,
      dateStrings: true,
      allowPublicKeyRetrieval: local && !ssl,
      ssl,
    });
    mysql.on("error", onConnectionLost);
    tunnel?.stream.once("close", onConnectionLost);
    return {
      mysql,
      close() {
        mysql.off("error", onConnectionLost);
        tunnel?.stream.off("close", onConnectionLost);
        mysql.destroy();
        tunnel?.close();
      },
    };
  } catch (error) {
    tunnel?.close();
    throw error;
  }
}
