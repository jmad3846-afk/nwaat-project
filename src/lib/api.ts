export type Role = "ADMIN" | "RECEPTION" | "DIAGNOSIS_DESK" | "TECHNICIAN_DESK";
export type User = {
  id: number;
  name: string;
  email: string;
  role: Role;
  desk_id: number | null;
  active: boolean;
};
export type Ticket = {
  id: number;
  reference: string;
  customer_name: string;
  customer_phone: string;
  brand: string;
  model: string;
  reported_issue: string;
  serial_imei?: string | null;
  repair_type?: "instant" | "standard" | string;
  status: string;
  diagnosis?: string;
  notes?: string;
  estimated_cost: string;
  parts_cost: string;
  currency?: "SYP" | "USD";
  exchange_rate?: string | number;
  requested_parts?: Array<{
    inventory_item_id: number;
    name: string;
    quantity: number;
    unit_price: string | number;
  }> | null;
  created_at?: string;
  approved_at: string | null;
  unlocked_at: string | null;
  repair_started_at: string | null;
  delivery_due_at: string | null;
  timer_remaining_seconds: number | null;
  desk_id?: number | null;
  technician_id?: number | null;
  security_code?: string | null;
  tracking_url?: string | null;
  tracking_path?: string | null;
  device_passcode?: string;
  missing_parts?: string[];
};
export type Desk = {
  id: number;
  name: string;
  active: boolean;
  active_technician?: Pick<User, "id" | "name" | "email"> | null;
};
export type Part = {
  id: number;
  name: string;
  sku: string;
  category: string;
  stock_quantity: number;
  minimum_warning_limit: number;
  unit_cost: string;
  price_syp: string;
  price_usd: string;
  sale_price: string;
};
export type Cashbox = {
  usd: number;
  syp: number;
  transactions: Array<{
    id: number;
    box: "USD" | "SYP";
    direction: "IN" | "OUT";
    category: string;
    amount: string;
    exchange_rate: string;
    description: string | null;
  }>;
};
export type ProfitReport = {
  period?: { from: string | null; to: string | null };
  revenues?: {
    sales: { total: number; count: number; details: Array<{ id: number; number: string | null; name: string | null; total: number; date: string }> };
    repairs: { total: number; count: number; details: Array<{ id: number; number: string | null; name: string | null; total: number; date: string }> };
  };
  expenses?: {
    sold_goods_cost: number;
    repair_parts_cost: number;
    operating: number;
    inventory_purchases_cash: number;
    details: Array<{ category: string; description: string | null; amount: number; date: string }>;
  };
  sales_revenue: number;
  sales_cost: number;
  repair_revenue: number;
  repair_parts_cost: number;
  expenses_and_wages: number;
  gross_profit: number;
  net_profit: number;
};
export type PersonType = "customer" | "supplier" | "both";
export type Person = {
  id: number;
  name: string;
  phone: string;
  type: PersonType;
  notes: string | null;
  invoices_count?: number;
};
export type StatementInvoice = {
  id: number;
  type: "purchase" | "sale" | "purchase_return" | "sale_return" | "repair";
  invoice_number: string | null;
  currency: "USD" | "SYP";
  exchange_rate: string;
  total: string;
  total_usd: string;
  direction: 1 | -1;
  running_balance_usd: number;
  created_at: string;
  lines: AccountingInvoice["lines"];
};
export type PersonStatement = {
  person: Person;
  summary: {
    sales_usd: number;
    purchases_usd: number;
    balance_usd: number;
    invoice_count: number;
    balances?: { SYP: number; USD: number };
  };
  invoices: StatementInvoice[];
  vouchers?: Array<{ id: number; type: "receipt" | "payment"; reference: string; currency: "SYP" | "USD"; amount: string; notes?: string | null; created_at: string; invoice_id?: number | null }>;
};
export type AccountingInvoice = {
  id: number;
  type: "purchase" | "sale" | "purchase_return" | "sale_return" | "repair";
  invoice_number: string | null;
  counterparty_name: string | null;
  person_id: number | null;
  person?: Pick<Person, "id" | "name" | "phone"> | null;
  original_invoice_id: number | null;
  currency: "USD" | "SYP";
  exchange_rate: string;
  total: string;
  total_usd: string;
  created_at: string;
  lines: Array<{
    inventory_item_id: number;
    quantity: number;
    unit_price: string;
    line_total: string;
    item?: Pick<Part, "id" | "name" | "sku">;
  }>;
};
export type RewardProgress = {
  id: number;
  name: string;
  email?: string;
  desk_id: number | null;
  desk_name?: string | null;
  completed: number;
  target: number;
  progress: number;
  remaining: number;
  close: boolean;
};
const KEY = "nwaat-auth-token";
export const token = {
  get: () => (typeof window === "undefined" ? null : localStorage.getItem(KEY)),
  set: (v: string) => localStorage.setItem(KEY, v),
  clear: () => localStorage.removeItem(KEY),
};
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  publicRequest = false,
  signal?: AbortSignal,
): Promise<T> {
  const credential = token.get();
  const requestId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const started = typeof performance !== "undefined" ? performance.now() : Date.now();
  const timeout = AbortSignal.timeout(15000);
  const requestSignal = signal
    ? (AbortSignal as typeof AbortSignal & { any?: (signals: AbortSignal[]) => AbortSignal }).any?.([signal, timeout]) || signal
    : timeout;
  let response: Response;
  try {
    response = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api"}${path}`,
      {
        method,
        headers: {
          Accept: "application/json",
          "X-Request-ID": requestId,
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(!publicRequest && credential
            ? { Authorization: `Bearer ${credential}` }
            : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
        signal: requestSignal,
      },
    );
    if (process.env.NODE_ENV !== "production") {
      console.debug(`[api] ${method} ${path} ${response.status} ${Math.round((performance.now() - started) * 10) / 10}ms`, {
        requestId,
        serverTiming: response.headers.get("Server-Timing"),
      });
    }
  } catch (e) {
    if (e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError")) {
      throw new Error(
        signal?.aborted
          ? "تم إلغاء الطلب القديم لأن هناك طلباً أحدث."
          : "انتهت مهلة الاتصال بالخادم. تأكد من تشغيل MySQL وLaravel باستخدام start-api.ps1.",
      );
    }
    if (e instanceof TypeError) {
      throw new Error(
        "تعذر الاتصال بالخادم. تأكد من تشغيل MySQL وLaravel باستخدام start-api.ps1.",
      );
    }
    throw e;
  }
  if (response.status === 401 && !publicRequest) {
    token.clear();
    window.dispatchEvent(new Event("nwaat:unauthorized"));
  }
  if (!response.ok) {
    const p = await response
      .json()
      .catch(() => ({ message: "تعذر الاتصال بالخادم" }));
    throw new Error(
      p.errors
        ? Object.values(p.errors).flat().join(" · ")
        : p.message || `HTTP ${response.status}`,
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
}
export async function all<T>(path: string): Promise<T[]> {
  let page = 1,
    result: T[] = [];
  for (;;) {
    const data = await api<{ data: T[]; next_page_url: string | null }>(
      `${path}${path.includes("?") ? "&" : "?"}page=${page}`,
    );
    result = result.concat(data.data);
    if (!data.next_page_url) return result;
    page++;
  }
}
export const personTypeLabels: Record<PersonType, string> = {
  customer: "عميل",
  supplier: "مورد",
  both: "عميل ومورد",
};
export const invoiceTypeLabels: Record<string, string> = {
  purchase: "فاتورة شراء",
  sale: "فاتورة مبيعات",
  purchase_return: "إرجاع مشتريات",
  sale_return: "إرجاع مبيعات",
  repair: "فاتورة صيانة",
};
export const labels: Record<string, string> = {
  pending_diagnosis: "قيد التشخيص",
  awaiting_customer_approval: "بانتظار موافقة العميل",
  assigned_to_desk: "مسند إلى الطاولة",
  awaiting_parts: "بانتظار قطعة",
  in_repair: "قيد الإصلاح",
  ready_for_delivery: "جاهز للتسليم",
  delivered: "تم التسليم",
  cancelled: "ملغي",
};
export const money = (v: number | string, currency: "SYP" | "USD" = "SYP") =>
  new Intl.NumberFormat("ar-SY", { style: "currency", currency }).format(Number(v));
