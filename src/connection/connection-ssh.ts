import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { Client } from "ssh2";
import { window, type SecretStorage } from "vscode";
import { SshTunnelError } from "./connection-errors";
import type { ConnectionCredentials, SshTunnel, SshTunnelCredentials, VerifySshHost } from "./connection-interfaces";

export function createSshHostVerifier(secrets: SecretStorage, isPanelDisposed: () => boolean): VerifySshHost {
  return async function verifySshHost(host, port, fingerprint) {
    const endpoint = createHash("sha256").update(JSON.stringify([host.toLowerCase(), port])).digest("hex");
    const key = "mysqlConnection.sshHost." + endpoint;
    const knownFingerprint = await secrets.get(key);
    if (knownFingerprint === fingerprint) return;
    if (isPanelDisposed()) throw new SshTunnelError("SSH_HOST_VERIFICATION_CANCELLED");

    const server = `${host} (port ${port})`;
    const action = knownFingerprint ? "Trust New Key" : "Trust and Connect";
    const choice = await window.showWarningMessage(
      knownFingerprint ? `The SSH host key for ${server} has changed.` : `Trust the SSH server at ${server}?`,
      {
        modal: true,
        detail: knownFingerprint
          ? `Verify the new fingerprint with the server administrator.\n\nPrevious key: ${knownFingerprint}\nNew key: ${fingerprint}`
          : `Host key fingerprint\n${fingerprint}`,
      },
      action,
    );
    if (choice !== action || isPanelDisposed()) {
      throw new SshTunnelError("SSH_HOST_VERIFICATION_CANCELLED");
    }

    await secrets.store(key, fingerprint);
  };
}

export async function openSshTunnel(
  sshTunnel: SshTunnelCredentials,
  { host, port }: Pick<ConnectionCredentials, "host" | "port">,
  verifyHost: VerifySshHost,
) {
  const { privateKeyPath, passphrase } = sshTunnel;
  const path = /^~[/\\]/.test(privateKeyPath) ? join(homedir(), privateKeyPath.slice(2)) : privateKeyPath;
  if (!isAbsolute(path)) {
    throw new SshTunnelError("SSH_INVALID_KEY_PATH");
  }

  const privateKey = await readFile(path).catch(() => {
    throw new SshTunnelError("SSH_KEY_READ_FAILED");
  });
  const client = new Client();

  return new Promise<SshTunnel>((resolve, reject) => {
    let verificationError: unknown;
    let forwardTimeout: NodeJS.Timeout | undefined;

    function fail(error: unknown): void {
      clearTimeout(forwardTimeout);
      reject(error);
      client.end();
    }

    client.on("error", error => {
      if (verificationError) return fail(verificationError);
      if (error.level === "client-authentication") {
        return fail(new SshTunnelError("SSH_AUTH_FAILED"));
      }
      if (error.level === "client-timeout") {
        return fail(new SshTunnelError("SSH_CONNECTION_TIMEOUT"));
      }

      fail(new SshTunnelError("SSH_CONNECTION_FAILED"));
    });
    client.once("close", () => {
      clearTimeout(forwardTimeout);
      reject(new SshTunnelError("SSH_CONNECTION_CLOSED"));
    });
    client.once("ready", () => {
      forwardTimeout = setTimeout(() => {
        fail(new SshTunnelError("SSH_FORWARD_TIMEOUT"));
      }, 8_000);

      // La cible MySQL est résolue côté SSH. 127.0.0.1 désigne alors le serveur SSH.
      client.forwardOut("127.0.0.1", 0, host, port, (error, stream) => {
        clearTimeout(forwardTimeout);
        if (error) {
          return fail(new SshTunnelError("SSH_FORWARD_FAILED"));
        }

        stream.once("close", () => client.end());
        resolve({
          stream,
          close() {
            stream.destroy();
            client.end();
          },
        });
      });
    });

    try {
      client.connect({
        host: sshTunnel.host,
        port: sshTunnel.port,
        username: sshTunnel.user,
        privateKey,
        passphrase: passphrase || undefined,
        readyTimeout: 60_000,
        keepaliveInterval: 15_000,
        hostVerifier(key: Buffer, verify: (trusted: boolean) => void) {
          const fingerprint = "SHA256:" + createHash("sha256").update(key).digest("base64").replace(/=+$/, "");
          void verifyHost(sshTunnel.host, sshTunnel.port, fingerprint).then(
            () => verify(true),
            error => {
              verificationError = error;
              verify(false);
            },
          );
        },
      });
    } catch {
      fail(new SshTunnelError("SSH_KEY_UNLOCK_FAILED"));
    }
  });
}
