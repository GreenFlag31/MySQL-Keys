import type { ConnectionErrorCode, SshTunnelErrorCode } from "./connection-interfaces";

export const CONNECTION_ERROR_MESSAGES = {
  ER_ACCESS_DENIED_ERROR: "Access denied. Check your username and password.",
  ER_DBACCESS_DENIED_ERROR: "This MySQL account cannot access the database.",
  ER_BAD_DB_ERROR: "The database was not found on this server.",
  ER_SECURE_TRANSPORT_REQUIRED: "The server requires a TLS connection.",
  HANDSHAKE_NO_SSL_SUPPORT: "The remote server must support TLS.",
  HANDSHAKE_SSL_ERROR: "TLS connection failed. Check the server name and certificate.",
  ETIMEDOUT: "The MySQL server did not respond in time.",
  ENOTFOUND: "The server name could not be resolved.",
  EAI_AGAIN: "The server name could not be resolved.",
  ECONNREFUSED: "Could not reach the MySQL server. Check the host and port.",
  EHOSTUNREACH: "Could not reach the MySQL server. Check the host and port.",
  ENETUNREACH: "Could not reach the MySQL server. Check the host and port.",

  SSH_INVALID_KEY_PATH: "Use an absolute path for the SSH private key or start it with ~/.",
  SSH_KEY_READ_FAILED: "Could not read the SSH private key. Check its path and permissions.",
  SSH_KEY_UNLOCK_FAILED: "Could not unlock the SSH private key. Check its format and passphrase.",
  SSH_AUTH_FAILED: "SSH authentication failed. Check the username and private key.",
  SSH_CONNECTION_TIMEOUT: "The SSH connection timed out.",
  SSH_CONNECTION_FAILED: "Could not connect to the SSH server. Check the host and port.",
  SSH_CONNECTION_CLOSED: "The SSH server closed the connection.",
  SSH_FORWARD_TIMEOUT: "The SSH server timed out opening the tunnel to MySQL.",
  SSH_FORWARD_FAILED: "Could not open the SSH tunnel. Check TCP forwarding and the MySQL host and port.",
  SSH_HOST_VERIFICATION_CANCELLED: "SSH host verification was cancelled.",
};

export class SshTunnelError extends Error {
  constructor(readonly code: SshTunnelErrorCode) {
    super(CONNECTION_ERROR_MESSAGES[code]);
    this.name = "SshTunnelError";
  }
}

/**
 * Use our own error messages because MySQL errors can include connection details.
 */
export function connectionError(error: unknown): string {
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  if (typeof code === "string" && Object.hasOwn(CONNECTION_ERROR_MESSAGES, code)) {
    return CONNECTION_ERROR_MESSAGES[code as ConnectionErrorCode];
  }

  return "The MySQL connection failed. Check the server settings.";
}
