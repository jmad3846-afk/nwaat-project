import { QZ_CERTIFICATE, QZ_PRIVATE_KEY } from "./qz-cert";

/**
 * Thin wrapper around the locally bundled QZ Tray library (`public/qz-tray.js`).
 *
 * QZ Tray runs on the workshop PC and forwards print jobs straight to the
 * thermal printer, so the cashier no longer has to save a PDF and print it.
 * Every request is signed with the local keypair that QZ Tray trusts through
 * `%PROGRAMDATA%\qz\override.crt`.
 */

type QzSecurity = {
  setCertificatePromise: (handler: () => Promise<string>) => void;
  setSignaturePromise: (factory: (data: string) => unknown) => void;
  setSignatureAlgorithm: (algorithm: string) => void;
};

type QzWebsocket = {
  isActive: () => boolean;
  connect: (options?: { retries?: number; delay?: number }) => Promise<void>;
};

type Qz = {
  websocket: QzWebsocket;
  security: QzSecurity;
  printers: {
    find: (name: string) => Promise<string | string[]>;
    getDefault: () => Promise<string>;
  };
  configs: {
    create: (printer: string | string[], options?: Record<string, unknown>) => unknown;
  };
  print: (config: unknown, data: unknown[]) => Promise<void>;
};

declare global {
  interface Window {
    qz?: Qz;
  }
}

export const PRINTER_NAME =
  process.env.NEXT_PUBLIC_PRINTER_NAME || "Xprinter XP-365B";

const SCRIPT_ID = "qz-tray-library";

let libraryPromise: Promise<Qz> | null = null;

function loadLibrary(): Promise<Qz> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("QZ Tray is only available in the browser."));
  }
  if (window.qz) return Promise.resolve(window.qz);
  if (!libraryPromise) {
    libraryPromise = new Promise<Qz>((resolve, reject) => {
      const existing = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
      const script = existing ?? document.createElement("script");
      const done = () => {
        if (window.qz) resolve(window.qz);
        else reject(new Error("QZ Tray library did not initialise."));
      };
      script.addEventListener("load", done, { once: true });
      script.addEventListener("error", () => reject(new Error("QZ Tray library failed to load.")), {
        once: true,
      });
      if (!existing) {
        script.id = SCRIPT_ID;
        script.src = "/qz-tray.js";
        script.async = true;
        document.head.appendChild(script);
      }
    });
  }
  return libraryPromise;
}

function pemToBuffer(pem: string): ArrayBuffer {
  const base64 = pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes.buffer;
}

function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index]);
  }
  return btoa(binary);
}

async function signRequest(data: string): Promise<string> {
  const subtle = typeof window !== "undefined" ? window.crypto?.subtle : undefined;
  if (!subtle) {
    throw new Error("WebCrypto is unavailable. Open the app from http://localhost.");
  }
  const key = await subtle.importKey(
    "pkcs8",
    pemToBuffer(QZ_PRIVATE_KEY),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const signature = await subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(data),
  );
  return bufferToBase64(signature);
}

export async function connectQz(): Promise<Qz> {
  const qz = await loadLibrary();
  if (qz.websocket.isActive()) return qz;
  qz.security.setCertificatePromise(() => Promise.resolve(QZ_CERTIFICATE));
  qz.security.setSignaturePromise((data) => {
    return (resolve: (value: string) => void, reject: (reason: unknown) => void) => {
      signRequest(data).then(resolve, reject);
    };
  });
  qz.security.setSignatureAlgorithm("SHA512");
  await qz.websocket.connect({ retries: 2, delay: 1 });
  return qz;
}

async function resolvePrinter(qz: Qz, preferred: string): Promise<string> {
  try {
    const found = await qz.printers.find(preferred);
    if (Array.isArray(found)) return found[0];
    if (found) return found;
  } catch {
    // Fall through to the system default printer.
  }
  return qz.printers.getDefault();
}

export async function printHtmlViaQz(html: string, printer = PRINTER_NAME): Promise<string> {
  const qz = await connectQz();
  const config = qz.configs.create(printer, {
    units: "mm",
    size: { width: 80, height: 90 },
    margins: 0,
    colorType: "grayscale",
    rasterize: true,
    scaleContent: true,
    interpolation: "nearest-neighbor",
    jobName: "Nwaat receipt",
  });
  await qz.print(config, [{ type: "html", format: "plain", data: html }]);
  return printer;
}
