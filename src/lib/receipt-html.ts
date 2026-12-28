import QRCode from "qrcode";

/**
 * Minimal thermal receipt: customer copy = 4-digit code + QR; desk copy = code only.
 */

export type PrintableReceipt = {
  ticket: {
    reference: string;
    brand: string;
    model: string;
    customer_name: string;
    reported_issue: string;
  };
  part_a: { tracking_url: string; security_code?: string | null };
  part_b: { security_code: string };
  logo?: string | null;
  qr_logo_enabled?: boolean;
  qr_logo_thermal?: boolean;
  workshop_name?: string;
};

function escapeHtml(value: string | null | undefined): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

const STYLES = `
  @page { size: 80mm 90mm; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; }
  html, body { margin: 0; padding: 0; background: #fff; color: #000; }
  body {
    width: 80mm;
    direction: rtl;
    font-family: "Segoe UI", Tahoma, "Arial", sans-serif;
    font-size: 14px;
    line-height: 1.4;
    text-align: center;
  }
  .copy { width: 80mm; padding: 3mm 4mm 4mm; text-align: center; }
  .cut { border-top: 1px dashed #555; height: 0; margin: 4mm 0; }
  .workshop { margin: 0 0 2mm; font-size: 16px; font-weight: 900; }
  .tag { font-size: 12px; font-weight: 800; margin: 0 0 3mm; }
  .code {
    display: block;
    margin: 2mm 0;
    font-size: 48px;
    font-weight: 900;
    letter-spacing: 0.18em;
    line-height: 1.05;
  }
  .qr-wrap { position: relative; width: 44mm; height: 44mm; margin: 2mm auto 0; }
  .qr { width: 44mm; height: 44mm; }
  .qr-logo { position: absolute; width: 16%; max-width: 8mm; height: auto; left: 42%; top: 42%; padding: 1.2mm; background: #fff; border-radius: 1mm; }
  .caption { margin: 2mm 0 0; font-size: 12px; font-weight: 700; }
  .ref { margin: 2mm 0 0; font-family: Consolas, "Courier New", monospace; font-size: 11px; color: #555; }
`;

export async function buildReceiptHtml(receipt: PrintableReceipt): Promise<string> {
  let qr = "";
  try {
    qr = await Promise.race([
      QRCode.toDataURL(receipt.part_a.tracking_url, {
        margin: 1,
        width: 360,
        errorCorrectionLevel: "H",
        color: { dark: "#000000", light: "#ffffff" },
      }),
      new Promise<string>((_, reject) =>
        setTimeout(() => reject(new Error("qr timeout")), 5000),
      ),
    ]);
  } catch {
    qr = "";
  }

  const workshop = escapeHtml(receipt.workshop_name || "نواة للصيانة");
  const codeA = escapeHtml(receipt.part_a.security_code || "----");
  const codeB = escapeHtml(receipt.part_b.security_code);
  const reference = escapeHtml(receipt.ticket.reference);

  const customerCopy = `
    <section class="copy">
      <p class="workshop">${workshop}</p>
      <p class="tag">نسخة العميل · A</p>
      ${qr ? `<div class="qr-wrap"><img class="qr" src="${qr}" alt="" />${receipt.qr_logo_enabled && receipt.logo && receipt.qr_logo_thermal ? `<img class="qr-logo" src="${escapeHtml(receipt.logo)}" alt="" />` : ""}</div>` : ""}
      <strong class="code">${codeA}</strong>
      <p class="caption">امسح QR أو أدخل الرمز لمتابعة الإصلاح</p>
      <p class="ref">${reference}</p>
    </section>`;

  const deskCopy = `
    <section class="copy">
      <p class="workshop">${workshop}</p>
      <p class="tag">طاولة العمل · B</p>
      <strong class="code">${codeB}</strong>
      <p class="caption">احتفظ بهذه النسخة؛ لا يمكن استرجاع الرمز.</p>
      <p class="ref">${reference}</p>
    </section>`;

  return `<!doctype html>
<html dir="rtl" lang="ar">
<head><meta charset="utf-8" /><title>${reference}</title><style>${STYLES}</style></head>
<body>${customerCopy}<div class="cut"></div>${deskCopy}</body>
</html>`;
}
