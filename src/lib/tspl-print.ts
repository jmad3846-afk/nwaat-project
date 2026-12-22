/**
 * Minimal thermal receipt via raw TSPL.
 *
 * Content: QR code + 4-digit code (written twice, one under the other).
 * No other information. Compact layout to minimize paper.
 */

export const PRINTER_NAME =
  process.env.NEXT_PUBLIC_PRINTER_NAME || "Xprinter XP-365B";

export type TsplReceipt = {
  tracking_url: string;
  security_code: string;
};

export async function printTsplViaQz(receipt: TsplReceipt): Promise<string> {
  const qzModule = await import("./qz-print");
  const qz = await qzModule.connectQz();

  const code = receipt.security_code || "----";
  const url = receipt.tracking_url || "";

  // QR: cell_width=5 → ~185×185 dots (23 mm) for a 70-char URL. Centered: (640-185)/2 = 227.
  // Code: font 4 at 3×3 → 72×108 dots per char. 4 chars = 288 dots. Centered: (640-288)/2 = 176.
  const lines: string[] = [];
  lines.push("SIZE 80 mm, 0 mm");
  lines.push("GAP 0, 0");
  lines.push("DIRECTION 0");
  lines.push("CLS");

  // QR code (top, centered) — needs ~185 dots height, starts at y=10, ends at y=195
  lines.push(`QRCODE 227,10,L,5,A,0,"${url}"`);

  // 4-digit code (large, centered) — first copy, well below QR (y=210)
  lines.push(`TEXT 176,210,"4",0,3,3,"${code}"`);

  // 4-digit code (large, centered) — second copy, one under the other (y=330)
  lines.push(`TEXT 176,330,"4",0,3,3,"${code}"`);

  lines.push("PRINT 1");

  const tspl = lines.join("\r\n") + "\r\n";

  const config = qz.configs.create(PRINTER_NAME, {
    forceRaw: true,
  });
  await qz.print(config, [{ type: "raw", format: "plain", data: tspl }]);
  return PRINTER_NAME;
}
