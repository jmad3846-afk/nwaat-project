"use client";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { InputHTMLAttributes } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Contact,
  Clock,
  Cpu,
  Inbox,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  Moon,
  Package,
  PackageCheck,
  PackagePlus,
  QrCode,
  Plus,
  FileText,
  Phone,
  Printer,
  ReceiptText,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Stethoscope,
  Sun,
  Trash2,
  TrendingUp,
  Trophy,
  Upload,
  User,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  Wallet,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import {
  api,
  all,
  token,
  User as TUser,
  Ticket,
  Part,
  Desk,
  labels,
  money,
  RewardProgress,
  Cashbox,
  ProfitReport,
  AccountingInvoice,
  Person,
  PersonStatement,
  personTypeLabels,
  invoiceTypeLabels,
} from "../lib/api";
import { sfx } from "../lib/sfx";
import Countdown from "../components/Countdown";
import { printTsplViaQz } from "../lib/tspl-print";
import { PRINTER_NAME } from "../lib/qz-print";

type Receipt = {
  ticket: Ticket;
  part_a: { tracking_url: string; security_code?: string | null };
  part_b: { security_code: string };
  logo?: string | null;
  qr_logo_enabled?: boolean;
  qr_logo_thermal?: boolean;
  workshop_name?: string;
};

type MenuItem = { key: string; label: string; icon: LucideIcon };

function internalTrackingUrl(rawUrl?: string | null, path?: string | null): string {
  const trackingPath = path || (rawUrl ? (() => {
    try { return new URL(rawUrl).pathname; } catch { return rawUrl; }
  })() : "/track");
  return typeof window === "undefined" ? trackingPath : `${window.location.origin}${trackingPath.startsWith("/") ? trackingPath : `/${trackingPath}`}`;
}

export default function Home() {
  const [user, setUser] = useState<TUser | null>(null),
    [loading, setLoading] = useState(true),
    [tab, setTab] = useState("tickets"),
    [tickets, setTickets] = useState<Ticket[]>([]),
    [parts, setParts] = useState<Part[]>([]),
    [desks, setDesks] = useState<Desk[]>([]),
    [staff, setStaff] = useState<TUser[]>([]),
    [former, setFormer] = useState<TUser[]>([]),
    [selected, setSelected] = useState<Ticket | null>(null),
    [receipt, setReceipt] = useState<Receipt | null>(null),
    [autoPrintReceipt, setAutoPrintReceipt] = useState(false),
    [printState, setPrintState] = useState<
      "idle" | "printing" | "sent" | "fallback"
    >("idle"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState(""),
    [deskFilter, setDeskFilter] = useState("all"),
    [repairTypeFilter, setRepairTypeFilter] = useState("all"),
    [showClosed, setShowClosed] = useState(false),
    [deliveredCount, setDeliveredCount] = useState(0),
    [archiveOpen, setArchiveOpen] = useState(false),
    [count, setCount] = useState(0),
    [theme, setTheme] = useState<"dark" | "light">("dark"),
    [sound, setSound] = useState(true),
    [rewards, setRewards] = useState<RewardProgress[]>([]),
    [cashbox, setCashbox] = useState<Cashbox | null>(null),
    [profits, setProfits] = useState<ProfitReport | null>(null),
    [invoices, setInvoices] = useState<AccountingInvoice[]>([]),
    [people, setPeople] = useState<Person[]>([]),
    [statement, setStatement] = useState<PersonStatement | null>(null);
  const [checkoutMode, setCheckoutMode] = useState<"cash" | "credit">("cash");
  const [pendingActions, setPendingActions] = useState<Set<string>>(new Set());
  const abortControllerRef = useRef<AbortController | null>(null);
  const selectedIdRef = useRef<number | null>(null);
  const [intakeName, setIntakeName] = useState("");
  const [intakePhone, setIntakePhone] = useState("");
  const [technicians, setTechnicians] = useState<
    { id: number; name: string; desk_id: number }[]
  >([]);
  const [settings, setSettings] = useState<{
    name: string;
    phone: string | null;
    address: string | null;
    logo: string | null;
    tracking_welcome_text?: string | null;
    tracking_footer_text?: string | null;
    tracking_warranty_notes?: string | null;
    tracking_banner?: string | null;
    tracking_banner_enabled?: boolean;
    qr_logo_enabled?: boolean;
    qr_logo_thermal?: boolean;
    public_track_base_url?: string | null;
    inventory_locked_at?: string | null;
  } | null>(null);

  const refresh = useCallback(async (u: TUser) => {
    const sessionToken = token.get();
    const [ts, ps, ds, archiveSummary] = await Promise.all([
      all<Ticket>("/tickets"),
      all<Part>("/inventory"),
      all<Desk>("/desks"),
      u.role === "ADMIN" || u.role === "RECEPTION"
        ? api<{ total: number }>("/tickets/delivered-archive?per_page=1")
        : Promise.resolve({ total: 0 }),
    ]);
    if (!sessionToken || token.get() !== sessionToken) return;
    setTickets(ts);
    setParts(ps);
    setDesks(ds);
    setDeliveredCount(archiveSummary.total);
    if (u.role === "ADMIN") {
      const [a, b] = await Promise.all([
        all<TUser>("/staff?type=current"),
        all<TUser>("/staff?type=former"),
      ]);
      setStaff(a);
      setFormer(b);
      setSettings(await api("/settings"));
    }
    if (u.role === "ADMIN" || u.role === "TECHNICIAN_DESK") {
      const reward = await api<
        { data: RewardProgress[] } | RewardProgress
      >("/rewards");
      setRewards(
        "data" in reward
          ? reward.data
          : reward
            ? [reward]
            : [],
      );
    }
    if (u.role !== "TECHNICIAN_DESK") {
      const q = await api<{ count: number }>("/tickets/diagnosis-queue");
      setCount(q.count);
      if (u.role === "ADMIN" || u.role === "RECEPTION")
        setTechnicians(await api("/technicians"));
    }
    if (u.role === "ADMIN" || u.role === "RECEPTION") {
      setCashbox(await api<Cashbox>("/accounting/cashbox"));
      setInvoices(await all<AccountingInvoice>("/accounting/invoices"));
      setPeople(await all<Person>("/people"));
    }
    if (u.role === "ADMIN") {
      setProfits(await api<ProfitReport>("/accounting/profits"));
    }
  }, []);

  useEffect(() => {
    const reset = () => {
      setUser(null);
      setSelected(null);
      setReceipt(null);
      setTickets([]);
      setParts([]);
      setStaff([]);
      setFormer([]);
    };
    window.addEventListener("nwaat:unauthorized", reset);
    if (token.get())
      api<TUser>("/auth/me")
        .then((u) => {
          setUser(u);
          void refresh(u).catch((e) =>
            setError(e instanceof Error ? e.message : "تعذر تحميل البيانات"),
          );
        })
        .catch((e) => {
          token.clear();
          setError(e instanceof Error ? e.message : "تعذر التحقق من الجلسة");
        })
        .finally(() => setLoading(false));
    else setLoading(false);
    return () => window.removeEventListener("nwaat:unauthorized", reset);
  }, [refresh]);

  useEffect(() => {
    if (!user) return;
    const i = setInterval(
      () => refresh(user).catch((e) => setError(e.message)),
      15000,
    );
    return () => clearInterval(i);
  }, [user, refresh]);

  const printReceipt = useCallback(async (data: Receipt) => {
    setPrintState("printing");
    try {
      await Promise.race([
        printTsplViaQz({
          tracking_url: data.part_a.tracking_url,
          security_code: data.part_a.security_code || data.part_b.security_code,
          logo: data.logo,
          embed_logo: !!data.qr_logo_enabled && !!data.qr_logo_thermal,
        }),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("QZ Tray timeout")), 25000),
        ),
      ]);
      setPrintState("sent");
      sfx.play("save");
    } catch {
      setPrintState("fallback");
      window.print();
    }
  }, []);

  useEffect(() => {
    if (!receipt || !autoPrintReceipt) return;
    setAutoPrintReceipt(false);
    void printReceipt(receipt);
  }, [receipt, autoPrintReceipt, printReceipt]);

  useEffect(() => {
    setTheme(
      document.documentElement.dataset.theme === "light" ? "light" : "dark",
    );
    setSound(sfx.isEnabled());
  }, []);

  // نغمة نقر واحدة على كل أزرار البرنامج. نلتقط في مرحلة capture حتى تعمل
  // قبل معالجات React، ونتخطى العناصر المعلّمة بـ data-sfx="none".
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const control = target?.closest?.<HTMLElement>(
        "button, a, [role='button']",
      );
      if (!control) return;
      if (control.getAttribute("data-sfx") === "none") return;
      if (control.hasAttribute("disabled")) return;
      sfx.tap();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("nwaat-theme", next);
    } catch {
      /* storage unavailable */
    }
  };

  const toggleSound = () => setSound(sfx.toggle());

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return tickets.filter((t) => {
      const tabMatch =
        (tab !== "diagnosis" || ["pending_diagnosis", "awaiting_customer_approval"].includes(t.status)) &&
        (tab !== "delivery" || t.status === "ready_for_delivery");
      const searchMatch = !needle ||
        `${t.reference} ${t.customer_name} ${t.customer_phone} ${t.brand} ${t.model} ${t.serial_imei || ""} ${t.security_code || ""}`
          .toLowerCase().includes(needle);
      return tabMatch && searchMatch &&
        (deskFilter === "all" || String(t.desk_id || "") === deskFilter) &&
        (repairTypeFilter === "all" || t.repair_type === repairTypeFilter) &&
        (showClosed || !["delivered", "cancelled"].includes(t.status));
    });
  }, [tickets, tab, search, deskFilter, repairTypeFilter, showClosed]);

  const kanbanColumns = useMemo(() => [
    { status: "pending_diagnosis", label: "قيد التشخيص", icon: Stethoscope },
    { status: "awaiting_customer_approval", label: "بانتظار موافقة العميل", icon: Clock },
    { status: "awaiting_parts", label: "بانتظار قطعة", icon: Package },
    { status: "assigned_to_desk", label: "مسند للطاولة / بانتظار الكود", icon: ShieldCheck },
    { status: "in_repair", label: "قيد الإصلاح", icon: Wrench },
    { status: "ready_for_delivery", label: "جاهز للتسليم", icon: PackageCheck },
    { status: "delivered", label: "تم التسليم", icon: CheckCircle2 },
    { status: "cancelled", label: "ملغى", icon: X },
  ].map((column) => ({
    ...column,
    tickets: column.status === "delivered" ? [] : shown.filter((t) => t.status === column.status),
  })), [shown]);

  const run = async (fn: () => Promise<void>, refreshAfter = true, actionKey = "global") => {
    if (pendingActions.has(actionKey)) return;
    setPendingActions((current) => new Set(current).add(actionKey));
    if (actionKey === "global") setBusy(true);
    setError("");
    try {
      await fn();
      // Mutations already return the changed resource. Do not make the user
      // wait for every dashboard read before the button becomes responsive.
      // Refresh in the background so a slow secondary read cannot block the UI.
      if (refreshAfter && user && token.get()) {
        void refresh(user).catch((e) =>
          setError(e instanceof Error ? e.message : "تعذر تحديث البيانات"),
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تنفيذ العملية");
      sfx.play("error");
    } finally {
      setPendingActions((current) => {
        const next = new Set(current);
        next.delete(actionKey);
        return next;
      });
      if (actionKey === "global") setBusy(false);
    }
  };

  const pending = (actionKey: string) => pendingActions.has(actionKey);

  const form =
    (fn: (v: Record<string, FormDataEntryValue>) => Promise<void>) =>
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(e.currentTarget));
      void run(() => fn(v));
    };

  const update = async (v: unknown) => {
    if (!selected) return;
    await api(`/tickets/${selected.id}/status`, "PUT", v);
    setSelected(await api<Ticket>(`/tickets/${selected.id}`));
  };

  const openReceipt = async (id: number) => {
    setPrintState("idle");
    setReceipt(await api<Receipt>(`/tickets/${id}/receipt`));
  };

  const saveInvoice = async (type: string, payload: unknown) => {
    await api(`/accounting/invoices/${type}`, "POST", payload);
    if (user) await refresh(user);
  };

  const loadProfits = async (from?: string, to?: string) => {
    const query = from && to ? `?from=${from}&to=${to}` : "";
    setProfits(await api<ProfitReport>(`/accounting/profits${query}`));
  };

  if (loading)
    return (
      <main className="loading-screen" dir="rtl">
        <div className="inner">
          <span className="spinner" />
          <p>جاري التحقق من الجلسة…</p>
        </div>
      </main>
    );

  if (!user)
    return (
      <main className="auth-screen" dir="rtl">
        <section className="auth-card">
          <div className="auth-head">
            <div className="brand-mark brand-mark-lg">
              <Cpu size={28} />
            </div>
            <div className="toggle-group">
              <button
                type="button"
                className="theme-toggle"
                onClick={toggleSound}
                data-sfx="none"
                aria-label={sound ? "كتم الصوت" : "تشغيل الصوت"}
                aria-pressed={sound}
              >
                {sound ? <Volume2 size={17} /> : <VolumeX size={17} />}
              </button>
              <button
                type="button"
                className="theme-toggle"
                onClick={toggleTheme}
                aria-label="تبديل المظهر"
              >
                {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
              </button>
            </div>
          </div>
          <h1 className="auth-title">
            نواة <span className="text-gold">للصيانة</span>
          </h1>
          <p className="auth-sub">تسجيل الدخول إلى مساحة العمل</p>
          <form
            className="auth-form"
            style={{ marginTop: 24 }}
            onSubmit={form(async (v) => {
              const r = await api<{ token: string; user: TUser }>(
                "/auth/login",
                "POST",
                v,
                true,
              );
              token.set(r.token);
              setTab("tickets");
              setUser(r.user);
              await refresh(r.user);
            })}
          >
            <Field
              label="البريد الإلكتروني"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
            <Field
              label="كلمة المرور"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
            {error && (
              <div role="alert" className="alert alert-error">
                <AlertTriangle size={17} />
                {error}
              </div>
            )}
            <button disabled={busy} className="btn btn-gold btn-block">
              {busy ? <span className="spinner" /> : null}
              {busy ? "جاري الدخول…" : "تسجيل الدخول"}
            </button>
            <p className="auth-foot">
              <ShieldCheck size={15} />
              صلاحيات مرتبطة بالدور وطاولة العمل
            </p>
          </form>
        </section>
      </main>
    );

  const admin = user.role === "ADMIN",
    reception = admin || user.role === "RECEPTION",
    diagnosis = admin || user.role === "DIAGNOSIS_DESK",
    tech = user.role === "TECHNICIAN_DESK";
  const themeClass =
    user.role === "TECHNICIAN_DESK"
      ? `theme-desk-${(((user.desk_id ?? 1) - 1) % 6) + 1}`
      : `theme-${user.role.toLowerCase().replaceAll("_", "-")}`;

  const menu: MenuItem[] = [
    {
      key: "tickets",
      label: tech ? "طاولة العمل" : "لوحة الطلبات",
      icon: tech ? Wrench : LayoutDashboard,
    },
    ...(reception
      ? [
          { key: "intake", label: "استلام جهاز", icon: PackagePlus },
          { key: "delivery", label: "جاهز للتسليم", icon: PackageCheck },
        ]
      : []),
    ...(diagnosis
      ? [{ key: "diagnosis", label: "مكتب التشخيص", icon: Stethoscope }]
      : []),
    { key: "inventory", label: "قطع الغيار", icon: Boxes },
    ...(reception
      ? [
          { key: "people", label: "العملاء والموردون", icon: Contact },
          { key: "invoices", label: "الفواتير", icon: FileText },
          { key: "cashbox", label: "الصندوق والتحويل", icon: Wallet },
        ]
      : []),
    ...(admin
      ? [
          { key: "staff", label: "الفريق والطاولات", icon: Users },
          { key: "settings", label: "إعدادات النظام", icon: Settings },
          { key: "rewards", label: "المكافآت والجوائز", icon: Trophy },
          { key: "profits", label: "الأرباح", icon: TrendingUp },
        ]
      : tech
        ? [{ key: "rewards", label: "تقدمي والمكافآت", icon: Trophy }]
        : []),
  ];
  const canEditDiagnosis =
    diagnosis &&
    !!selected &&
    ["pending_diagnosis", "awaiting_customer_approval"].includes(
      selected.status,
    ) &&
    !selected.approved_at;

  const pageTitle = menu.find((x) => x.key === tab)?.label ?? "لوحة الطلبات";
  const dateLine = new Intl.DateTimeFormat("ar-SY", {
    dateStyle: "full",
    timeZone: "Asia/Damascus",
  }).format(new Date());

  const activeCount = tickets.filter(
    (t) => !["delivered", "cancelled"].includes(t.status),
  ).length;
  const repairCount = tickets.filter((t) => t.status === "in_repair").length;
  const readyCount = tickets.filter(
    (t) => t.status === "ready_for_delivery",
  ).length;
  const lowStock = parts.filter(
    (p) => p.stock_quantity <= p.minimum_warning_limit,
  ).length;
  const assignedCount = tickets.filter(
    (t) =>
      t.desk_id &&
      ["assigned_to_desk", "awaiting_parts", "in_repair"].includes(t.status),
  ).length;
  const technicianOverload = assignedCount > 20;
  const soonCount = tickets.filter((t) => {
    if (t.status !== "in_repair" || !t.delivery_due_at) return false;
    const remaining = Date.parse(t.delivery_due_at) - Date.now();
    return remaining > 0 && remaining <= 10 * 60 * 1000;
  }).length;

  const logout = () =>
    void run(async () => {
      await api("/auth/logout", "POST");
      token.clear();
      setUser(null);
      setSelected(null);
      setReceipt(null);
      setTickets([]);
      setParts([]);
      setStaff([]);
      setFormer([]);
    });

  return (
    <div className={`app-shell ${themeClass}`} dir="rtl">
      <aside className="app-sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Cpu size={22} />
          </div>
          <div>
            <strong>
              نواة <span className="text-gold">للتقنية</span>
            </strong>
            <p>WORKSHOP OS</p>
          </div>
        </div>

        <p className="nav-group-label">مساحة العمل</p>
        <nav className="sidebar-nav" aria-label="التنقل الرئيسي">
          {menu.map((item) => (
            <button
              key={item.key}
              onClick={() => {
                setTab(item.key);
                setSelected(null);
                setStatement(null);
                setSearch("");
              }}
              className={`nav-link ${tab === item.key ? "active" : ""}`}
              aria-current={tab === item.key ? "page" : undefined}
            >
              <item.icon size={18} />
              <span>{item.label}</span>
              {item.key === "diagnosis" && count > 0 && (
                <span className="nav-badge num">{count}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="user-chip">
            <div className="user-avatar">{user.name.trim().charAt(0)}</div>
            <div className="meta">
              <strong>{user.name}</strong>
              <span>
                {user.role}
                {user.desk_id ? ` · DESK ${user.desk_id}` : ""}
              </span>
            </div>
          </div>
          <div className="row-actions">
            <button
              className="btn btn-ghost btn-sm"
              style={{ flex: 1 }}
              onClick={logout}
              disabled={busy}
            >
              <LogOut size={15} />
              تسجيل الخروج
            </button>
            <div className="toggle-group">
              <button
                type="button"
                className="theme-toggle"
                onClick={toggleSound}
                data-sfx="none"
                aria-label={sound ? "كتم الصوت" : "تشغيل الصوت"}
                aria-pressed={sound}
              >
                {sound ? <Volume2 size={17} /> : <VolumeX size={17} />}
              </button>
              <button
                type="button"
                className="theme-toggle"
                onClick={toggleTheme}
                aria-label="تبديل المظهر"
              >
                {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
              </button>
            </div>
          </div>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <div>
            <p className="date">
              <Calendar size={14} />
              {dateLine}
            </p>
            <h1>{pageTitle}</h1>
          </div>
          <div className="topbar-actions">
            <span className="chip chip-accent">
              <User size={13} />
              {user.role}
            </span>
            <button
              disabled={busy}
              className="btn btn-muted btn-sm"
              onClick={() => void run(async () => {})}
            >
              <RefreshCw size={15} />
              تحديث
            </button>
          </div>
        </header>

        {error && (
          <div role="alert" className="alert alert-error" style={{ marginBottom: 20 }}>
            <AlertTriangle size={17} />
            {error}
          </div>
        )}
        {count > 10 && (
          <div
            className="alert alert-warning"
            style={{ marginBottom: 20 }}
          >
            <AlertTriangle size={17} />
            تحذير ضغط التشخيص: {count} جهازاً بانتظار التشخيص
          </div>
        )}
        {technicianOverload && (
          <div className="alert alert-warning" style={{ marginBottom: 20 }}>
            <AlertTriangle size={17} />
            تحذير ضغط طاولات الفنيين: {assignedCount} جهازاً مسنداً حالياً،
            والحد الموصى به 20 جهازاً.
          </div>
        )}
        {tech && soonCount > 0 && (
          <div className="alert alert-warning" style={{ marginBottom: 20 }}>
            <Clock size={17} />
            تنبيه: يوجد {soonCount} جهاز يقترب موعد إصلاحه من الانتهاء.
          </div>
        )}

        <div className="stats-grid">
          <StatCard
            icon={Smartphone}
            label="الأجهزة النشطة"
            value={activeCount}
            hint="قيد المعالجة حالياً"
            accent
          />
          <StatCard
            icon={Wrench}
            label="قيد الإصلاح"
            value={repairCount}
            hint="على طاولات الفنيين"
          />
          <StatCard
            icon={PackageCheck}
            label="جاهز للتسليم"
            value={readyCount}
            hint="بانتظار استلام العملاء"
          />
          <StatCard
            icon={Package}
            label="مخزون منخفض"
            value={lowStock}
            hint="تحت حد التنبيه"
          />
        </div>

        {["tickets", "diagnosis", "delivery"].includes(tab) && (
          <>
            <div className="toolbar kanban-toolbar">
              <div className="search-box">
                <Search size={17} />
                <input
                  aria-label="بحث الطلبات"
                  className="input"
                  placeholder="عميل، هاتف، IMEI، جهاز أو كود…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              {(admin || user.role === "RECEPTION") && (
                <select className="input filter-select" value={deskFilter} onChange={(e) => setDeskFilter(e.target.value)} aria-label="تصفية الطاولة">
                  <option value="all">كل الطاولات</option>
                  {desks.map((desk) => <option key={desk.id} value={desk.id}>{desk.name}</option>)}
                </select>
              )}
              <select className="input filter-select" value={repairTypeFilter} onChange={(e) => setRepairTypeFilter(e.target.value)} aria-label="تصفية نوع الإصلاح">
                <option value="all">كل أنواع الإصلاح</option>
                <option value="instant">إصلاح فوري</option>
                <option value="standard">إصلاح عادي</option>
              </select>
              <button type="button" className={`btn btn-sm ${showClosed ? "btn-gold" : "btn-muted"}`} onClick={() => setShowClosed((value) => !value)}>
                {showClosed ? "إخفاء المنتهية" : "إظهار المنتهية"}
              </button>
              <span className="chip num">{shown.length} طلب</span>
            </div>

            <div className="kanban-board" aria-label="لوحة حالات الطلبات">
              {kanbanColumns.map((column) => (
                <section className={`kanban-column ${column.status === "delivered" ? "kanban-column-closed" : ""}`} key={column.status}>
                  <header className={`kanban-column-head ${column.status === "delivered" ? "kanban-archive-trigger" : ""}`} onClick={column.status === "delivered" ? () => setArchiveOpen(true) : undefined} role={column.status === "delivered" ? "button" : undefined} tabIndex={column.status === "delivered" ? 0 : undefined}>
                    <div><column.icon size={16} /><strong>{column.label}</strong></div>
                    <span className={`chip num ${column.status === "pending_diagnosis" && column.tickets.length > 10 ? "chip-warning" : ""}`}>{column.status === "delivered" ? deliveredCount : column.tickets.length}</span>
                  </header>
                  {column.status === "pending_diagnosis" && column.tickets.length > 10 && <div className="kanban-warning"><AlertTriangle size={14} /> ضغط تشخيص مرتفع</div>}
                  <div className="kanban-column-body">
                    {column.tickets.map((t) => <TicketKanbanCard key={t.id} ticket={t} onOpen={(ticket) => {
                      abortControllerRef.current?.abort();
                      const controller = new AbortController();
                      abortControllerRef.current = controller;
                      selectedIdRef.current = ticket.id;
                      setSelected(ticket);
                      void api<Ticket>(`/tickets/${ticket.id}`, "GET", undefined, false, controller.signal).then((fresh) => {
                        if (selectedIdRef.current === ticket.id && !controller.signal.aborted) setSelected(fresh);
                      }).catch(() => undefined);
                    }} />)}
                    {column.status === "delivered" ? <button className="kanban-archive-open" onClick={() => setArchiveOpen(true)}>فتح أرشيف التسليم ←</button> : !column.tickets.length && <span className="kanban-empty">لا توجد أجهزة</span>}
                  </div>
                </section>
              ))}
            </div>
            {archiveOpen && <DeliveredArchiveModal count={deliveredCount} onClose={() => setArchiveOpen(false)} onReceipt={(id) => void run(async () => openReceipt(id), false)} />}
          </>
        )}

        {tab === "intake" && reception && (
          <form
            className="card card-pad form-section"
            onSubmit={form(async (v) => {
              const receiptData = await api<Receipt>("/tickets", "POST", v);
              setPrintState("idle");
              setReceipt(receiptData);
              setAutoPrintReceipt(true);
              sfx.play("save");
              setIntakeName("");
              setIntakePhone("");
              setTab("tickets");
            })}
          >
            <div>
              <p className="eyebrow">استقبال</p>
              <h2 className="card-title" style={{ fontSize: 20 }}>
                بيانات العميل والجهاز
              </h2>
            </div>
            <div className="form-grid">
              <PersonPicker
                label="اسم العميل"
                name="customer_name"
                people={people.filter((p) => p.type !== "supplier")}
                value={intakeName}
                placeholder="ابحث بالاسم أو رقم الهاتف…"
                onSelect={(person, text) => {
                  setIntakeName(text);
                  if (person) setIntakePhone(person.phone);
                }}
                required
              />
              <Field
                label="رقم الهاتف"
                name="customer_phone"
                value={intakePhone}
                onChange={(e) => setIntakePhone(e.target.value)}
                required
              />
              <BrandSelect />
              <Field label="الموديل" name="model" required />
              <Field label="Serial / IMEI" name="serial_imei" />
              <Field
                label="رمز قفل الجهاز (اختياري)"
                name="device_passcode"
                type="password"
              />
            </div>
            <label className="field">
              <span>العطل المبلغ عنه</span>
              <textarea
                name="reported_issue"
                className="input"
                required
                maxLength={5000}
                placeholder="اوصف العطل الذي أبلغ عنه العميل…"
              />
            </label>
            <div className="form-actions">
              <button disabled={busy} className="btn btn-gold">
                <Plus size={16} />
                حفظ وطباعة الإيصال
              </button>
            </div>
          </form>
        )}

        {tab === "inventory" && (
          <div className="form-section">
            {admin && settings && (
              <section className="card card-pad inventory-approval-bar">
                <div>
                  <p className="eyebrow">ضبط المخزون</p>
                  <strong>
                    {settings.inventory_locked_at
                      ? "المخزون معتمد ومقفل"
                      : "المخزون ما زال قابلًا للتأسيس"}
                  </strong>
                </div>
                {!settings.inventory_locked_at && (
                  <button
                    className="btn btn-gold"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await api("/inventory/approve", "POST");
                      })
                    }
                  >
                    <ShieldCheck size={16} />
                    اعتماد المخزون
                  </button>
                )}
              </section>
            )}
            {admin && (
              <form
                className="card card-pad form-section"
                onSubmit={form(async (v) => {
                  await api("/inventory", "POST", v);
                })}
              >
                <div>
                  <p className="eyebrow">مخزون</p>
                  <h2 className="card-title" style={{ fontSize: 20 }}>
                    إضافة قطعة غيار
                  </h2>
                </div>
                <div className="form-grid">
                  <Field label="الاسم" name="name" required />
                  <Field label="SKU" name="sku" required />
                  <Field label="الفئة" name="category" required />
                  <Field
                    label="الكمية"
                    name="stock_quantity"
                    type="number"
                    required
                  />
                  <Field
                    label="حد التنبيه"
                    name="minimum_warning_limit"
                    type="number"
                    required
                  />
                  <Field
                    label="تكلفة الوحدة"
                    name="unit_cost"
                    type="number"
                    required
                  />
                  <Field
                    label="سعر SYP"
                    name="price_syp"
                    type="number"
                    required
                  />
                  <Field
                    label="سعر USD"
                    name="price_usd"
                    type="number"
                    required
                  />
                  <Field
                    label="سعر البيع"
                    name="sale_price"
                    type="number"
                    required
                  />
                </div>
                {settings?.inventory_locked_at && (
                  <div className="alert alert-warning">
                    <ShieldCheck size={17} />
                    تم اعتماد المخزون. تغيير الكميات يتم فقط عبر فواتير الشراء والبيع.
                  </div>
                )}
                <div className="form-actions">
                  <button disabled={busy} className="btn btn-gold">
                    <Plus size={16} />
                    إضافة القطعة
                  </button>
                </div>
              </form>
            )}

            {parts.length ? (
              <div className="card table-wrap">
                <table>
                  <thead>
                    <tr>
                      {[
                        "الصنف",
                        "الفئة",
                        "الكمية",
                        "التكلفة",
                        ...(admin ? ["إدارة"] : []),
                      ].map((x) => (
                        <th key={x}>{x}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {parts.map((p) => {
                      const low =
                        p.stock_quantity <= p.minimum_warning_limit;
                      return (
                        <tr key={p.id}>
                          <td>
                            <strong>{p.name}</strong>
                            <small
                              className="block font-mono text-faint"
                              style={{ fontSize: 12 }}
                            >
                              {p.sku}
                            </small>
                          </td>
                          <td>
                            <span className="chip">{p.category}</span>
                          </td>
                          <td className={low ? "stock-low" : "num"}>
                            {p.stock_quantity}
                            {low ? " · منخفض" : ""}
                          </td>
                          <td className="num money">
                            <span className="block">شراء: {money(p.unit_cost)}</span>
                            <span className="block text-accent">بيع: {money(p.sale_price)}</span>
                          </td>
                          {admin && (
                            <td>
                              <form
                                className="row-actions"
                                onSubmit={form(async (v) => {
                                  await api(`/inventory/${p.id}`, "PUT", {
                                    ...p,
                                    stock_quantity: Number(v.qty),
                                    price_syp: Number(v.price_syp),
                                    price_usd: Number(v.price_usd),
                                    sale_price: Number(v.sale_price),
                                  });
                                })}
                              >
                                <input
                                  aria-label="الكمية"
                                  className="input"
                                  name="qty"
                                  type="number"
                                  min="0"
                                  defaultValue={p.stock_quantity}
                                  readOnly={!!settings?.inventory_locked_at}
                                />
                                <input
                                  aria-label="سعر البيع"
                                  className="input"
                                  name="sale_price"
                                  type="number"
                                  min="0"
                                  step="any"
                                  defaultValue={p.sale_price}
                                />
                                <input
                                  aria-label="سعر SYP"
                                  className="input"
                                  name="price_syp"
                                  type="number"
                                  min="0"
                                  step="any"
                                  defaultValue={p.price_syp}
                                />
                                <input
                                  aria-label="سعر USD"
                                  className="input"
                                  name="price_usd"
                                  type="number"
                                  min="0"
                                  step="any"
                                  defaultValue={p.price_usd}
                                />
                                <button
                                  disabled={busy}
                                  className="btn btn-muted btn-sm"
                                >
                                  <Save size={14} />
                                  حفظ
                                </button>
                                <button
                                  disabled={busy}
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  onClick={() =>
                                    void run(async () => {
                                      await api(`/inventory/${p.id}`, "DELETE");
                                    })
                                  }
                                >
                                  <Trash2 size={14} />
                                  أرشفة
                                </button>
                              </form>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                icon={Boxes}
                title="المخزون فارغ"
                text="أضف أول قطعة غيار لتبدأ برصدها واستهلاكها أثناء الإصلاح."
              />
            )}
          </div>
        )}

        {tab === "settings" && admin && settings && (
          <form
            className="card card-pad form-section"
            style={{ maxWidth: 720 }}
            onSubmit={form(async (v) => {
              const file = v.logo instanceof File && v.logo.size ? v.logo : null;
              const logo = file ? await fileToDataUrl(file) : settings.logo;
              const bannerFile = v.tracking_banner instanceof File && v.tracking_banner.size ? v.tracking_banner : null;
              const banner = bannerFile ? await fileToDataUrl(bannerFile) : settings.tracking_banner;
              setSettings(
                await api("/settings", "PUT", {
                  name: v.name,
                  phone: v.phone,
                  address: v.address,
                  public_track_base_url: v.public_track_base_url || null,
                  logo,
                  tracking_welcome_text: v.tracking_welcome_text,
                  tracking_footer_text: v.tracking_footer_text,
                  tracking_warranty_notes: v.tracking_warranty_notes,
                  tracking_banner: banner,
                  tracking_banner_enabled: v.tracking_banner_enabled === "on",
                  qr_logo_enabled: v.qr_logo_enabled === "on",
                  qr_logo_thermal: v.qr_logo_thermal === "on",
                }),
              );
            })}
          >
            <div>
              <p className="eyebrow">النظام</p>
              <h2 className="card-title" style={{ fontSize: 20 }}>
                بيانات الورشة
              </h2>
            </div>
            <Field
              label="اسم الورشة"
              name="name"
              defaultValue={settings.name}
              required
            />
            <Field
              label="هاتف الورشة"
              name="phone"
              defaultValue={settings.phone || ""}
            />
            <Field
              label="العنوان"
              name="address"
              defaultValue={settings.address || ""}
            />
            <Field label="رابط التتبع العام للـ QR" name="public_track_base_url" type="url" defaultValue={settings.public_track_base_url || ""} placeholder="https://your-domain.example" />
            <div className="alert alert-warning" style={{ marginTop: 4 }}>
              رابط المعاينة الداخلي يستخدم عنوان الصفحة الحالي دائماً. اترك هذا الحقل فارغاً للتطوير المحلي؛ لمسح QR من الهاتف، استخدم رابطاً متاحاً على الشبكة مثل عنوان LAN أو HTTPS.
            </div>
            <Field label="رسالة الترحيب في صفحة التتبع" name="tracking_welcome_text" defaultValue={settings.tracking_welcome_text || "مرحباً بك، يمكنك متابعة حالة جهازك هنا."} />
            <Field label="ملاحظات الضمان" name="tracking_warranty_notes" defaultValue={settings.tracking_warranty_notes || ""} />
            <Field label="النص الختامي" name="tracking_footer_text" defaultValue={settings.tracking_footer_text || "شكراً لثقتكم بنا."} />
            <label className="field">
              <span>شعار الورشة (PNG أو JPG)</span>
              <input className="input" name="logo" type="file" accept="image/png,image/jpeg,image/webp" />
            </label>
            <label className="field"><span>صورة أو بانر صفحة التتبع</span><input className="input" name="tracking_banner" type="file" accept="image/png,image/jpeg,image/webp" /></label>
            <div className="settings-options">
              <label><input type="checkbox" name="tracking_banner_enabled" defaultChecked={settings.tracking_banner_enabled ?? false} /> عرض البانر للعملاء</label>
              <label><input type="checkbox" name="qr_logo_enabled" defaultChecked={settings.qr_logo_enabled ?? true} /> تضمين الشعار داخل QR الرقمي</label>
              <label><input type="checkbox" name="qr_logo_thermal" defaultChecked={settings.qr_logo_thermal ?? false} /> تضمين الشعار في طباعة QR الحرارية</label>
            </div>
            {settings.logo && (
              <div className="settings-logo-preview">
                <img src={settings.logo} alt="الشعار الحالي" />
                <span className="text-muted">سيظهر هذا الشعار في الإيصالات.</span>
              </div>
            )}
            <div className="form-actions">
              <button disabled={busy} className="btn btn-gold">
                <Save size={16} />
                حفظ الإعدادات
              </button>
            </div>
          </form>
        )}

        {tab === "people" && reception && (
          <PeoplePanel
            people={people}
            statement={statement}
            busy={busy}
            onSubmit={form(async (v) => {
              await api("/people", "POST", v);
            })}
            onOpen={(id) =>
              void run(async () => {
                setStatement(await api<PersonStatement>(`/people/${id}`));
              })
            }
            onClose={() => setStatement(null)}
            onVoucher={(payload) => void run(async () => { await api("/accounting/vouchers", "POST", payload); if (statement) setStatement(await api<PersonStatement>(`/people/${statement.person.id}`)); })}
          />
        )}

        {tab === "invoices" && reception && (
          <AccountingWorkspace
            parts={parts}
            invoices={invoices}
            people={people}
            busy={busy}
            onSave={(type, payload) => void run(() => saveInvoice(type, payload))}
          />
        )}

        {tab === "cashbox" && reception && cashbox && (
          <CashboxPanel cashbox={cashbox} busy={busy} onAction={(path, payload) => void run(async () => {
            await api(path, "POST", payload);
            if (user) await refresh(user);
          })} />
        )}

        {tab === "profits" && admin && profits && (
          <ProfitPanel
            report={profits}
            busy={busy}
            onFilter={(from, to) => void run(() => loadProfits(from, to))}
          />
        )}

        {tab === "rewards" && (admin || tech) && (
          <div className="form-section">
            <section className="card card-pad">
              <p className="eyebrow">الإنجاز والتحفيز</p>
              <h2 className="card-title" style={{ fontSize: 22 }}>
                {admin ? "المكافآت والجوائز" : "تقدمي والمكافآت"}
              </h2>
              <p className="text-muted" style={{ margin: "8px 0 0" }}>
                {admin
                  ? "حدد عدد الأجهزة التي يجب إكمالها ليستحق كل فني المكافأة."
                  : "تابع عدد الأجهزة التي أكملتها واقترب من مكافأتك القادمة."}
              </p>
            </section>
            <div className="reward-grid">
              {rewards.map((reward) => (
                <article className={`card reward-card ${reward.close ? "reward-close" : ""}`} key={reward.id}>
                  <div className="reward-card-head">
                    <div className="user-avatar"><Trophy size={18} /></div>
                    <div>
                      <h3>{reward.name}</h3>
                      <p>{reward.desk_name || "فني"}</p>
                    </div>
                    {reward.close && <span className="badge status-awaiting_customer_approval">قريب من المكافأة</span>}
                  </div>
                  <div className="reward-numbers">
                    <strong>{reward.completed}</strong>
                    <span>/ {reward.target} جهاز مكتمل</span>
                  </div>
                  <div className="progress-track" aria-label={`التقدم ${reward.progress}%`}>
                    <span className="progress-bar" style={{ width: `${reward.progress}%` }} />
                  </div>
                  <div className="reward-foot">
                    <span>{reward.progress}% من الهدف</span>
                    <span>{reward.remaining ? `باقي ${reward.remaining}` : "استحق المكافأة"}</span>
                  </div>
                  {admin && (
                    <form
                      className="row-actions reward-target-form"
                      onSubmit={form(async (v) => {
                        await api(`/rewards/${reward.id}`, "PUT", { target: Number(v.target) });
                      })}
                    >
                      <label className="field" style={{ flex: 1 }}>
                        <span>هدف المكافأة</span>
                        <input className="input" name="target" type="number" min="1" defaultValue={reward.target} />
                      </label>
                      <button className="btn btn-muted btn-sm" disabled={busy}>
                        <Save size={14} />
                        حفظ الهدف
                      </button>
                    </form>
                  )}
                </article>
              ))}
            </div>
            {!rewards.length && <EmptyState icon={Trophy} title="لا يوجد فنيون نشطون" text="أضف فنيًا من صفحة الفريق لبدء تتبع المكافآت." />}
          </div>
        )}

        {tab === "staff" && admin && (
          <div className="form-section">
            <form
              className="card card-pad form-section"
              onSubmit={form(async (v) => {
                await api("/desks", "POST", v);
              })}
            >
              <div>
                <p className="eyebrow">طاولات العمل</p>
                <h2 className="card-title" style={{ fontSize: 20 }}>
                  إضافة طاولة وفني
                </h2>
              </div>
              <Field label="اسم الطاولة" name="name" required />
              <div className="form-grid">
                <Field label="اسم الفني" name="technician_name" required />
                <Field
                  label="البريد الإلكتروني للفني"
                  name="technician_email"
                  type="email"
                  required
                />
                <Field
                  label="كلمة مرور الفني (12 حرفاً على الأقل)"
                  name="technician_password"
                  type="password"
                  required
                />
              </div>
              <div className="form-actions">
                <button disabled={busy} className="btn btn-gold">
                  <Plus size={16} />
                  إضافة الطاولة والفني
                </button>
              </div>
            </form>

            <section className="card">
              <div className="card-head">
                <div>
                  <p className="eyebrow">التشغيل</p>
                  <h2 className="card-title">طاولات العمل</h2>
                </div>
                <span className="chip num">{desks.length} طاولة</span>
              </div>
              <div className="form-section" style={{ padding: 24 }}>
                {desks.length ? (
                  desks.map((d) => (
                    <form
                      className="card card-pad form-section"
                      key={d.id}
                      onSubmit={form(async (v) => {
                        const updates: Record<string, string | boolean> = {
                          name: String(v.name),
                          active: v.active === "on",
                        };
                        if (
                          v.technician_name ||
                          v.technician_email ||
                          v.technician_password
                        ) {
                          if (v.technician_name)
                            updates.technician_name = String(v.technician_name);
                          if (v.technician_email)
                            updates.technician_email = String(
                              v.technician_email,
                            );
                          if (v.technician_password)
                            updates.technician_password = String(
                              v.technician_password,
                            );
                        }
                        await api(`/desks/${d.id}`, "PUT", updates);
                      })}
                    >
                      <div
                        className="row-actions"
                        style={{ justifyContent: "space-between" }}
                      >
                        <label
                          className="field"
                          style={{ flex: 1, minWidth: 200 }}
                        >
                          <span>اسم الطاولة</span>
                          <input
                            name="name"
                            className="input"
                            defaultValue={d.name}
                          />
                        </label>
                        <label
                          className="field"
                          style={{ width: "auto", paddingTop: 26 }}
                        >
                          <span className="row-actions">
                            <input
                              name="active"
                              type="checkbox"
                              defaultChecked={d.active}
                            />
                            نشطة
                          </span>
                        </label>
                      </div>
                      {d.active && (
                        <div className="form-grid">
                          <Field
                            label="اسم الفني"
                            name="technician_name"
                            defaultValue={d.active_technician?.name || ""}
                            required={!d.active_technician}
                          />
                          <Field
                            label="البريد الإلكتروني للفني"
                            name="technician_email"
                            type="email"
                            defaultValue={d.active_technician?.email || ""}
                            required={!d.active_technician}
                          />
                          <Field
                            label={
                              d.active_technician
                                ? "كلمة مرور جديدة (اختياري، 12 حرفاً على الأقل)"
                                : "كلمة مرور الفني (12 حرفاً على الأقل)"
                            }
                            name="technician_password"
                            type="password"
                            required={!d.active_technician}
                          />
                        </div>
                      )}
                      <div className="form-actions">
                        <button disabled={busy} className="btn btn-muted">
                          <Save size={15} />
                          حفظ الطاولة والفني
                        </button>
                      </div>
                    </form>
                  ))
                ) : (
                  <EmptyState
                    icon={Users}
                    title="لا توجد طاولات بعد"
                    text="أضف أول طاولة عمل مع الفني المسؤول عنها."
                  />
                )}
              </div>
            </section>

            <form
              className="card card-pad form-section"
              onSubmit={form(async (v) => {
                await api("/users", "POST", {
                  ...v,
                  desk_id: v.desk_id ? Number(v.desk_id) : null,
                });
              })}
            >
              <div>
                <p className="eyebrow">الصلاحيات</p>
                <h2 className="card-title" style={{ fontSize: 20 }}>
                  إضافة موظف
                </h2>
              </div>
              <div className="form-grid">
                <Field label="الاسم" name="name" required />
                <Field
                  label="البريد الإلكتروني"
                  name="email"
                  type="email"
                  required
                />
                <Field
                  label="كلمة المرور (12 حرفاً على الأقل)"
                  name="password"
                  type="password"
                  required
                />
                <label className="field">
                  <span>الدور</span>
                  <select className="input" name="role">
                    {[
                      "RECEPTION",
                      "DIAGNOSIS_DESK",
                      "TECHNICIAN_DESK",
                      "ADMIN",
                    ].map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>الطاولة</span>
                  <select className="input" name="desk_id">
                    <option value="">بدون طاولة</option>
                    {desks
                      .filter((d) => d.active)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
              <div className="form-actions">
                <button disabled={busy} className="btn btn-gold">
                  <Plus size={16} />
                  إضافة الموظف
                </button>
              </div>
            </form>

            {[
              ["الفريق الحالي", staff],
              ["أرشيف الموظفين", former],
            ].map(([title, list]) => (
              <section className="card" key={String(title)}>
                <div className="card-head">
                  <h2 className="card-title">{String(title)}</h2>
                  <span className="chip num">{(list as TUser[]).length}</span>
                </div>
                <div style={{ padding: "6px 0" }}>
                  {(list as TUser[]).length ? (
                    (list as TUser[]).map((s) => (
                      <div
                        className="row-actions"
                        style={{
                          justifyContent: "space-between",
                          padding: "14px 24px",
                          borderBottom: "1px solid var(--line)",
                        }}
                        key={s.id}
                      >
                        <div className="row-actions">
                          <div className="user-avatar">
                            {s.name.trim().charAt(0)}
                          </div>
                          <div>
                            <strong style={{ fontWeight: 800 }}>
                              {s.name}
                            </strong>
                            <p
                              className="font-mono text-faint"
                              style={{ margin: 0, fontSize: 12 }}
                            >
                              #{s.id} · {s.role} · {s.email}
                            </p>
                          </div>
                        </div>
                        {s.id !== user.id && (
                          <button
                            disabled={busy}
                            className={`btn btn-sm ${s.active ? "btn-danger" : "btn-muted"}`}
                            onClick={() =>
                              void run(async () => {
                                await api(`/users/${s.id}`, "PUT", {
                                  active: !s.active,
                                });
                              })
                            }
                          >
                            {s.active ? "أرشفة" : "استعادة"}
                          </button>
                        )}
                      </div>
                    ))
                  ) : (
                    <EmptyState
                      icon={Users}
                      title="لا يوجد موظفون"
                      text="أضف موظفين لمنحهم صلاحيات الوصول إلى النظام."
                    />
                  )}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      {selected && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true">
            <header className="modal-head">
              <div>
                <p className="eyebrow">
                  طلب #{selected.id} · {selected.reference}
                </p>
                <h2>
                  {selected.brand} {selected.model}
                </h2>
                <span
                  className={`badge status-${selected.status}`}
                  style={{ marginTop: 8 }}
                >
                  {labels[selected.status]}
                </span>
                <WorkflowSteps status={selected.status} />
              </div>
              <button
                aria-label="إغلاق"
                className="close-btn"
                onClick={() => {
                  selectedIdRef.current = null;
                  abortControllerRef.current?.abort();
                  setSelected(null);
                }}
              >
                <X size={18} />
              </button>
            </header>

            <div className="modal-body">
              {error && (
                <div role="alert" className="alert alert-error">
                  <AlertTriangle size={17} />
                  {error}
                </div>
              )}
              {tech && selected.status === "in_repair" && selected.delivery_due_at && (
                <RepairWarning due={selected.delivery_due_at} />
              )}

              <div className="kv">
                <div className="kv-item">
                  <span>العميل</span>
                  <strong>{selected.customer_name}</strong>
                </div>
                <div className="kv-item">
                  <span>الهاتف</span>
                  <strong dir="ltr">
                    {selected.customer_phone}
                  </strong>
                </div>
                <div className="kv-item">
                  <span>التكلفة الإجمالية</span>
                  <strong className="text-gold money">
                    {money(
                      Number(selected.estimated_cost) +
                        Number(selected.parts_cost),
                      selected.currency || "SYP",
                    )}
                  </strong>
                </div>
                <div className="kv-item">
                  <span>الموعد المتبقي</span>
                  <strong>
                    <Countdown
                      due={selected.delivery_due_at}
                      status={selected.status}
                      pausedSeconds={selected.timer_remaining_seconds}
                    />
                  </strong>
                </div>
              </div>

              <div className="modal-section">
                <h3>بيانات استلام الجهاز</h3>
                <div className="kv">
                  <div className="kv-item">
                    <span>الجهاز</span>
                    <strong>
                      {selected.brand} {selected.model}
                    </strong>
                  </div>
                  <div className="kv-item">
                    <span>Serial / IMEI</span>
                    <strong dir="ltr">{selected.serial_imei || "—"}</strong>
                  </div>
                  <div className="kv-item">
                    <span>نوع الإصلاح</span>
                    <strong>
                      {selected.repair_type
                        ? selected.repair_type === "instant"
                          ? "إصلاح فوري"
                          : "إصلاح عادي"
                        : "يحدد بعد موافقة العميل"}
                    </strong>
                  </div>
                  <div className="kv-item">
                    <span>تاريخ الاستلام</span>
                    <strong>
                      {selected.created_at
                        ? new Date(selected.created_at).toLocaleString("ar-SY")
                        : "—"}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="modal-section">
                <h3>العطل المبلغ عنه</h3>
                <div className="note-box">{selected.reported_issue}</div>
              </div>

              {selected.device_passcode && (
                <div className="modal-section">
                  <h3>رمز قفل الجهاز</h3>
                  <div className="note-box">
                    <code>{selected.device_passcode}</code>
                  </div>
                </div>
              )}

              {selected.diagnosis && !canEditDiagnosis && (
                <div className="modal-section">
                  <h3>نتيجة التشخيص</h3>
                  <div className="note-box">{selected.diagnosis}</div>
                </div>
              )}

              {canEditDiagnosis && (
                <DiagnosisForm
                  key={selected.id}
                  ticket={selected}
                  parts={parts}
                  busy={busy || pending("diagnosis")}
                  onSubmit={(payload) =>
                    void run(async () => {
                      await update({
                        ...payload,
                        status: "awaiting_customer_approval",
                      });
                    }, true, "diagnosis")
                  }
                />
              )}

              {!!selected.requested_parts?.length && (
                <div className="modal-section">
                  <h3>قطع الغيار المطلوبة للإصلاح</h3>
                  <div className="card table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>القطعة</th>
                          <th>الكمية</th>
                          <th>التكلفة</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selected.requested_parts.map((p) => (
                          <tr key={p.inventory_item_id}>
                            <td>{p.name}</td>
                            <td className="num">{p.quantity}</td>
                            <td className="num">
                              {money(Number(p.unit_price) * p.quantity, selected.currency || "SYP")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="muted-note">
                    هذه قطع مخططة للتقدير. تُخصم من المخزون فقط عند بدء الفني للإصلاح وتأكيد استخدامها.
                  </p>
                </div>
              )}

              {reception && selected.status === "awaiting_customer_approval" && (
                <div className="modal-section">
                  <h3>موافقة العميل والتحويل</h3>
                  {!selected.approved_at && (
                    <label className="field">
                      <span>نوع الإصلاح</span>
                      <select
                        className="input"
                        value={selected.repair_type || "standard"}
                        onChange={(e) =>
                          void run(async () =>
                            update({ repair_type: e.target.value }),
                          )
                        }
                        disabled={busy}
                      >
                        <option value="standard">إصلاح عادي</option>
                        <option value="instant">إصلاح فوري</option>
                      </select>
                      <small className="field-hint">
                        العادي: 24 ساعة · الفوري: 4 ساعات. يبدأ المؤقت عند بدء الفني للإصلاح.
                      </small>
                    </label>
                  )}
                  {selected.repair_type && (
                    <p className="muted-note">
                      نوع الإصلاح: {selected.repair_type === "instant" ? "فوري" : "عادي"}
                    </p>
                  )}
                  <button
                    disabled={pending("approval") || !!selected.approved_at}
                    className={`btn ${selected.approved_at ? "btn-muted" : "btn-gold"}`}
                    onClick={() =>
                      void run(async () => {
                        await update({
                          approved: true,
                          repair_type: selected.repair_type || "standard",
                        });
                      }, true, "approval")
                    }
                  >
                    {selected.approved_at ? (
                      <>
                        <CheckCircle2 size={16} />
                        تم تسجيل موافقة العميل
                      </>
                    ) : (
                      "تأكيد موافقة العميل"
                    )}
                  </button>
                  {selected.approved_at && (
                    <form
                      className="form-grid"
                      onSubmit={form(async (v) => {
                        await api(
                          `/tickets/${selected.id}/route-desk`,
                          "PUT",
                          {
                            desk_id: Number(v.desk_id),
                            technician_id: Number(v.technician_id),
                          },
                        );
                        sfx.play("deliver");
                        setSelected(
                          await api<Ticket>(`/tickets/${selected.id}`),
                        );
                      })}
                    >
                      <label className="field">
                        <span>الطاولة</span>
                        <select className="input" name="desk_id" required>
                          {desks
                            .filter((d) => d.active)
                            .map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label className="field">
                        <span>الفني المسؤول</span>
                        <select className="input" name="technician_id" required>
                          {technicians.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ·{" "}
                              {desks.find((d) => d.id === t.desk_id)?.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="form-actions span-full">
                        <button disabled={busy} className="btn btn-gold">
                          تحويل إلى الطاولة
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              {(tech || admin) &&
                ["assigned_to_desk", "awaiting_parts"].includes(selected.status) &&
                !selected.unlocked_at && (
                <form
                  className="modal-section"
                  onSubmit={form(async (v) => {
                    await api(
                      `/tickets/${selected.id}/verify-code`,
                      "POST",
                      v,
                    );
                    setSelected(
                      await api<Ticket>(`/tickets/${selected.id}`),
                    );
                  })}
                >
                  <h3>التحقق من الجهاز</h3>
                  <Field
                    label="رمز أمان الطاولة من الإيصال B"
                    name="code"
                    required
                  />
                  <div className="form-actions">
                    <button disabled={busy} className="btn btn-gold">
                      <ShieldCheck size={16} />
                      تحقق من الرمز
                    </button>
                  </div>
                </form>
              )}

              {(tech || admin) &&
                ((selected.status === "assigned_to_desk" && selected.unlocked_at) ||
                  selected.status === "awaiting_parts") && (
                <form
                  className="modal-section"
                  onSubmit={form(async (v) => {
                    await api(`/tickets/${selected.id}/start-repair`, "POST", {
                      ...(v.delivery_minutes
                        ? { delivery_minutes: Number(v.delivery_minutes) }
                        : {}),
                      confirm_parts: true,
                    });
                    setSelected(await api<Ticket>(`/tickets/${selected.id}`));
                  })}
                >
                  <h3>
                    {selected.status === "awaiting_parts"
                      ? "استئناف الإصلاح"
                      : "بدء الإصلاح"}
                  </h3>
                  {selected.status === "awaiting_parts" &&
                    (selected.missing_parts?.length ?? 0) > 0 && (
                    <div className="alert alert-error">
                      <AlertTriangle size={17} />
                      قطع مفقودة: {selected.missing_parts!.join("، ")}. لا يمكن بدء
                      الإصلاح حتى تتوفر في المخزون.
                    </div>
                  )}
                  {selected.status === "awaiting_parts" &&
                    (selected.missing_parts?.length ?? 0) === 0 && (
                    <div className="alert alert-warning">
                      <Clock size={17} />
                      المؤقت متوقف. تأكيد استخدام القطع قبل البدء.
                    </div>
                  )}
                  {selected.status !== "awaiting_parts" && (
                    <Field
                      label="مدة الإصلاح بالدقائق"
                      name="delivery_minutes"
                      type="number"
                    />
                  )}
                  {selected.requested_parts?.length ? (
                    <div className="modal-section">
                      <h4>تأكيد استخدام القطع</h4>
                      <p className="muted-note">
                        تُخصم القطع من المخزون فقط عند تأكيد استخدامها.
                      </p>
                      <p className="muted-note">سيتم خصم القطع عند الضغط على «بدء الإصلاح» فقط.</p>
                    </div>
                  ) : null}
                  <div className="form-actions">
                    <button
                      disabled={
                        busy ||
                        (selected.status === "awaiting_parts" &&
                          (selected.missing_parts?.length ?? 0) > 0)
                      }
                      className="btn btn-gold"
                    >
                      <Wrench size={16} />
                      {selected.status === "awaiting_parts"
                        ? "بدء الإصلاح واستئناف المؤقت"
                        : "بدء الإصلاح"}
                    </button>
                  </div>
                </form>
              )}

              {(tech || admin) &&
                selected.status === "in_repair" &&
                selected.unlocked_at && (
                  <form
                    className="modal-section"
                    onSubmit={form(async (v) =>
                      update({
                        notes: v.notes,
                        ...(v.delivery_minutes
                          ? { delivery_minutes: Number(v.delivery_minutes) }
                          : {}),
                      }),
                    )}
                  >
                    <h3>متابعة الإصلاح</h3>
                    <div className="form-grid">
                      <Field
                        label="المدة المتبقية بالدقائق"
                        name="delivery_minutes"
                        type="number"
                      />
                      <label className="field">
                        <span>ملاحظات الإصلاح</span>
                        <textarea
                          className="input"
                          name="notes"
                          defaultValue={selected.notes || ""}
                        />
                      </label>
                    </div>
                    <div className="form-actions">
                      <button disabled={busy} className="btn btn-muted">
                        <Save size={15} />
                        حفظ الملاحظات والموعد
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className="btn btn-gold"
                        onClick={() =>
                          void run(async () =>
                            update({ status: "ready_for_delivery" }),
                          )
                        }
                      >
                        <PackageCheck size={16} />
                        جاهز للتسليم
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className="btn btn-muted"
                        onClick={() =>
                          void run(async () => update({ status: "awaiting_parts" }))
                        }
                      >
                        <Package size={16} />
                        بانتظار قطعة
                      </button>
                    </div>
                  </form>
                )}

            </div>

            {reception ||
            selected.status === "ready_for_delivery" ||
            (admin && !["delivered", "cancelled"].includes(selected.status)) ? (
              <footer className="modal-foot">
                {(admin || user.role === "RECEPTION") && selected.tracking_url && (
                  <a className="btn btn-muted" href={internalTrackingUrl(selected.tracking_url, selected.tracking_path)} target="_blank" rel="noopener noreferrer">
                    <QrCode size={16} />
                    معاينة صفحة العميل
                  </a>
                )}
                {reception && (
                  <button
                    disabled={busy}
                    className="btn btn-muted"
                    onClick={() =>
                      void run(async () => openReceipt(selected.id))
                    }
                  >
                    <Printer size={16} />
                    عرض الإيصال
                  </button>
                )}
                {selected.status === "ready_for_delivery" && (
                  <>
                    <a
                      className="btn btn-muted"
                      target="_blank"
                      rel="noopener noreferrer"
                      href={`https://wa.me/${selected.customer_phone.replace(/\D/g, "")}?text=${encodeURIComponent(`مرحباً ${selected.customer_name}، جهازك ${selected.brand} ${selected.model} جاهز للاستلام. رقم الطلب ${selected.reference}`)}`}
                    >
                      <MessageCircle size={16} />
                      إشعار واتساب
                    </a>
                    {reception && (
                      <>
                        <span className="chip">عملة التذكرة: {selected.currency || "SYP"}</span>
                        <select className="input input-compact" value={checkoutMode} onChange={(event) => setCheckoutMode(event.target.value as "cash" | "credit")} aria-label="طريقة التسوية"><option value="cash">نقدي</option><option value="credit">آجل / على الحساب</option></select>
                        <button
                          disabled={busy}
                          className="btn btn-gold"
                          onClick={() => void run(async () => {
                            await api(`/tickets/${selected.id}/checkout`, "PUT", { settlement_mode: checkoutMode });
                            setSelected(null);
                          })}
                        ><CheckCircle2 size={16} /> تأكيد التسليم</button>
                      </>
                    )}
                  </>
                )}
                {admin &&
                  !["delivered", "cancelled"].includes(selected.status) && (
                    <button
                      disabled={busy}
                      className="btn btn-danger"
                      onClick={() =>
                        void run(async () => update({ status: "cancelled" }))
                      }
                    >
                      <Trash2 size={15} />
                      إلغاء الطلب
                    </button>
                  )}
              </footer>
            ) : null}
          </section>
        </div>
      )}

      {receipt && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true">
            <header className="modal-head">
              <div>
                <p className="eyebrow">تم التسجيل بنجاح</p>
                <h2>إيصال استلام الجهاز</h2>
              </div>
              <button
                aria-label="إغلاق"
                className="close-btn"
                onClick={() => setReceipt(null)}
              >
                <X size={18} />
              </button>
            </header>
            <div className="modal-body">
              <div className="receipt-grid print-receipt">
                <article className="receipt-paper">
                  <p className="receipt-workshop">
                    {receipt.workshop_name || "نواة للصيانة"}
                  </p>
                  <p className="receipt-tag">نسخة العميل · A</p>
                  <QRCodeSVG
                    value={receipt.part_a.tracking_url}
                    size={120}
                    level="H"
                    imageSettings={receipt.qr_logo_enabled && receipt.logo ? {
                      src: receipt.logo,
                      height: 23,
                      width: 23,
                      excavate: true,
                    } : undefined}
                  />
                  <p className="receipt-caption">امسح QR أو أدخل الرمز لمتابعة الإصلاح</p>
                  <strong className="receipt-code">
                    {receipt.part_a.security_code || "----"}
                  </strong>
                </article>
                <div className="receipt-cut" />
                <article className="receipt-paper">
                  <p className="receipt-workshop">
                    {receipt.workshop_name || "نواة للصيانة"}
                  </p>
                  <p className="receipt-tag">طاولة العمل · B</p>
                  <strong className="receipt-code">
                    {receipt.part_b.security_code}
                  </strong>
                  <strong className="receipt-code receipt-code-second">
                    {receipt.part_b.security_code}
                  </strong>
                  <p className="receipt-caption">
                    احتفظ بهذه النسخة؛ لا يمكن استرجاع الرمز.
                  </p>
                </article>
              </div>
              {(admin || user.role === "RECEPTION") && receipt.part_a.tracking_url && (
                <button className="btn btn-muted" onClick={() => window.open(internalTrackingUrl(receipt.part_a.tracking_url), "_blank", "noopener,noreferrer")}>
                  معاينة صفحة العميل
                </button>
              )}
            </div>
            <footer className="modal-foot">
              <button
                className="btn btn-gold"
                disabled={printState === "printing"}
                onClick={() => window.print()}
              >
                <Printer size={16} />
                طباعة (Windows)
              </button>
              <button
                className="btn btn-muted"
                disabled={printState === "printing"}
                onClick={() => void printReceipt(receipt)}
              >
                <Printer size={16} />
                {printState === "printing" ? "جارٍ الإرسال…" : "طباعة (QZ)"}
              </button>
              <button
                className="btn btn-muted"
                onClick={() => setReceipt(null)}
              >
                إغلاق
              </button>
              {printState === "sent" && (
                <span className="print-status print-status-ok">
                  تم الإرسال إلى {PRINTER_NAME}
                </span>
              )}
              {printState === "fallback" && (
                <span className="print-status print-status-warn">
                  QZ غير متصل — استُخدمت نافذة الطباعة
                </span>
              )}
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}

function WorkflowSteps({ status }: { status: string }) {
  const steps = [
    ["pending_diagnosis", "استلام"],
    ["pending_diagnosis", "تشخيص"],
    ["awaiting_customer_approval", "موافقة"],
    ["assigned_to_desk", "طاولة الفني"],
    ["ready_for_delivery", "جاهز"],
    ["delivered", "تم التسليم"],
  ] as const;
  const order: Record<string, number> = {
    pending_diagnosis: 0,
    awaiting_customer_approval: 2,
    awaiting_parts: 3,
    assigned_to_desk: 3,
    in_repair: 3,
    ready_for_delivery: 4,
    delivered: 5,
    cancelled: -1,
  };
  const active = order[status] ?? 0;
  return (
    <ol className="workflow-steps" aria-label="مراحل الطلب">
      {steps.map(([key, label], index) => (
        <li key={`${key}-${label}`} className={index <= active ? "is-done" : ""}>
          <span>{index + 1}</span>
          <small>{label}</small>
        </li>
      ))}
    </ol>
  );
}

function DiagnosisForm({
  ticket,
  parts,
  busy,
  onSubmit,
}: {
  ticket: Ticket;
  parts: Part[];
  busy: boolean;
  onSubmit: (payload: {
    diagnosis: string;
    estimated_cost: number;
    currency: "SYP" | "USD";
    exchange_rate: number;
    requested_parts: Array<{ inventory_item_id: number; quantity: number }>;
  }) => void;
}) {
  const [diagnosis, setDiagnosis] = useState(ticket.diagnosis || "");
  const [serviceCost, setServiceCost] = useState(
    Number(ticket.estimated_cost) || 0,
  );
  const [currency, setCurrency] = useState<"SYP" | "USD">(ticket.currency || "SYP");
  const [exchangeRate, setExchangeRate] = useState<number>(
    currency === "USD" ? 1 : Number(ticket.exchange_rate || ""),
  );
  const [rows, setRows] = useState<
    Array<{ inventory_item_id: number; quantity: number }>
  >(
    (ticket.requested_parts || []).map((part) => ({
      inventory_item_id: part.inventory_item_id,
      quantity: part.quantity,
    })),
  );
  const available = parts;
  const priced = rows.map((row) => {
    const item = parts.find((p) => p.id === row.inventory_item_id);
    return {
      ...row,
      item,
      lineTotal: Number((currency === "USD" ? item?.price_usd : item?.price_syp) || 0) * row.quantity,
    };
  });
  const partsTotal = priced.reduce((sum, row) => sum + row.lineTotal, 0);
  const total = Number(serviceCost || 0) + partsTotal;

  const addRow = () => {
    const used = new Set(rows.map((r) => r.inventory_item_id));
    const next = available.find((p) => !used.has(p.id));
    if (next) setRows([...rows, { inventory_item_id: next.id, quantity: 1 }]);
  };

  return (
    <form
      className="modal-section"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          diagnosis,
          estimated_cost: Number(serviceCost || 0),
          currency,
          exchange_rate: currency === "USD" ? 1 : Number(exchangeRate || 0),
          requested_parts: rows,
        });
      }}
    >
      <h3>نتيجة التشخيص</h3>
      <label className="field">
        <span>نتيجة التشخيص</span>
        <textarea
          className="input"
          value={diagnosis}
          onChange={(e) => setDiagnosis(e.target.value)}
          placeholder="اذكر العطل الذي تم تشخيصه والإجراء المطلوب…"
          required
        />
      </label>
      <Field
        label="تكلفة الخدمة"
        name="estimated_cost"
        type="number"
        value={String(serviceCost)}
        onChange={(e) => setServiceCost(Number(e.target.value))}
        required
      />
      <div className="form-grid">
        <label className="field"><span>عملة التقدير</span><select className="input" value={currency} onChange={(e) => { const next = e.target.value as "SYP" | "USD"; setCurrency(next); setExchangeRate(next === "USD" ? 1 : (Number(ticket.exchange_rate) || 0)); }}><option value="SYP">ليرة سورية (افتراضي)</option><option value="USD">دولار أمريكي</option></select></label>
        {currency === "SYP" && (
          <Field label="سعر الصرف المثبت" name="diagnosis-exchange-rate" type="number" min="0.0001" value={String(exchangeRate)} onChange={(e) => setExchangeRate(Number(e.target.value))} required />
        )}
      </div>
      <div className="modal-section">
        <h3>قطع الغيار المطلوبة</h3>
        <p className="muted-note">
          الأسعار تُسحب تلقائيًا من قائمة {currency === "USD" ? "price_usd" : "price_syp"}. اختيار القطع هنا يضيفها إلى التقدير فقط. لا يخصم المخزون حتى يفتح
          الفني الجهاز ويؤكد بدء الإصلاح.
        </p>
        {priced.length ? (
          <div className="invoice-lines">
            {priced.map((row, index) => (
              <div className="invoice-line" key={`${index}-${row.inventory_item_id}`}>
                <label className="field">
                  <span>القطعة</span>
                  <select
                    className="input"
                    value={row.inventory_item_id}
                    onChange={(e) =>
                      setRows((current) =>
                        current.map((x, i) =>
                          i === index
                            ? {
                                ...x,
                                inventory_item_id: Number(e.target.value),
                              }
                            : x,
                        ),
                      )
                    }
                    required
                  >
                    {parts.map((p) => (
                      <option
                        key={p.id}
                        value={p.id}
                        disabled={priced.some(
                          (other, j) =>
                            j !== index && other.inventory_item_id === p.id,
                        )}
                      >
                        {p.name} · {p.stock_quantity} متوفر
                      </option>
                    ))}
                  </select>
                </label>
                <Field
                  label="الكمية"
                  name={`part-qty-${index}`}
                  type="number"
                  min="1"
                  max="1000000"
                  value={String(row.quantity)}
                  onChange={(e) =>
                    setRows((current) =>
                      current.map((x, i) =>
                        i === index
                          ? {
                              ...x,
                              quantity: Math.max(1, Number(e.target.value)),
                            }
                          : x,
                      ),
                    )
                  }
                  required
                />
                <strong className="invoice-line-total">
                  {money(row.lineTotal, currency)}
                </strong>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() =>
                    setRows((current) =>
                      current.filter((_, i) => i !== index),
                    )
                  }
                >
                  حذف
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted-note">لم تُضف أي قطعة غيار بعد.</p>
        )}
        <div className="form-actions">
          <button
            type="button"
            className="btn btn-muted"
            disabled={available.length === 0 || rows.length >= available.length}
            onClick={addRow}
          >
            <Plus size={15} /> إضافة قطعة
          </button>
        </div>
      </div>
      <div className="invoice-total">
        <span>
          تكلفة الخدمة {money(Number(serviceCost || 0), currency)} + قطع الغيار{" "}
          {money(partsTotal, currency)}
        </span>
        <strong>{money(total, currency)}</strong>
      </div>
      <div className="form-actions">
        <button disabled={busy} className="btn btn-gold">
          <CheckCircle2 size={16} />
          حفظ وإرسال لانتظار موافقة العميل
        </button>
      </div>
    </form>
  );
}

function PersonPicker({
  label,
  name,
  people,
  value,
  onSelect,
  required,
  disabled,
  placeholder,
}: {
  label: string;
  name: string;
  people: Person[];
  value: string;
  onSelect: (person: Person | null, text: string) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const query = value.trim().toLowerCase();
  const matches = people
    .filter((p) => `${p.name} ${p.phone}`.toLowerCase().includes(query))
    .slice(0, 8);

  return (
    <div className="field person-picker">
      <span>{label}</span>
      <input
        aria-label={label}
        className="input"
        name={name}
        value={value}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          const text = e.target.value;
          const exact = people.find(
            (p) => p.name.trim() === text.trim() && text.trim() !== "",
          );
          onSelect(exact ?? null, text);
          setOpen(true);
        }}
      />
      {open && !disabled && matches.length > 0 && (
        <ul className="person-picker-menu" role="listbox">
          {matches.map((p) => (
            <li key={p.id} role="option" aria-selected={value === p.name}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onSelect(p, p.name);
                  setOpen(false);
                }}
              >
                <strong>{p.name}</strong>
                <small>
                  {p.phone} · {personTypeLabels[p.type]}
                </small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Field({
  label,
  ...props
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        className="input"
        min={props.type === "number" ? 0 : undefined}
        step={props.type === "number" ? "any" : undefined}
        {...props}
      />
    </label>
  );
}

const PHONE_BRANDS = [
  "Apple",
  "Samsung",
  "Xiaomi",
  "Redmi",
  "POCO",
  "Huawei",
  "Honor",
  "OnePlus",
  "Oppo",
  "Realme",
  "Vivo",
  "Nokia",
  "Motorola",
  "Google Pixel",
  "Sony",
  "LG",
  "HTC",
  "Asus",
  "Lenovo",
  "ZTE",
  "TCL",
  "Tecno",
  "Infinix",
  "Itel",
  "Meizu",
  "Nothing",
  "BlackBerry",
  "Alcatel",
  "Microsoft Surface",
  "Acer",
  "Dell",
  "HP",
  "Microsoft",
  "Nintendo",
  "PlayStation",
  "Xbox",
  "Other / أخرى",
];

function BrandSelect() {
  return (
    <label className="field">
      <span>الشركة / النوع</span>
      <input
        className="input"
        name="brand"
        list="phone-brands"
        required
        placeholder="ابحث واختر الشركة…"
        autoComplete="off"
      />
      <datalist id="phone-brands">
        {PHONE_BRANDS.map((brand) => (
          <option key={brand} value={brand} />
        ))}
      </datalist>
    </label>
  );
}

function PeoplePanel({
  people,
  statement,
  busy,
  onSubmit,
  onOpen,
  onClose,
  onVoucher,
}: {
  people: Person[];
  statement: PersonStatement | null;
  busy: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onOpen: (id: number) => void;
  onClose: () => void;
  onVoucher: (payload: unknown) => void;
}) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState<"all" | Person["type"]>("all");
  const [voucherType, setVoucherType] = useState<"receipt" | "payment">("receipt");
  const [voucherCurrency, setVoucherCurrency] = useState<"SYP" | "USD">("SYP");
  const [voucherAmount, setVoucherAmount] = useState(0);
  const [voucherRate, setVoucherRate] = useState(1);
  const shown = people.filter((p) => {
    const inType = type === "all" || p.type === "both" || p.type === type;
    return (
      inType &&
      `${p.name} ${p.phone}`.toLowerCase().includes(search.toLowerCase())
    );
  });

  return (
    <div className="form-section">
      <form className="card card-pad form-section" onSubmit={onSubmit}>
        <div>
          <p className="eyebrow">الأطراف</p>
          <h2 className="card-title" style={{ fontSize: 20 }}>
            إضافة عميل أو مورد
          </h2>
        </div>
        <div className="form-grid">
          <Field label="الاسم" name="name" required />
          <Field label="رقم الهاتف" name="phone" required />
          <label className="field">
            <span>نوع الطرف</span>
            <select className="input" name="type" defaultValue="customer">
              <option value="customer">عميل</option>
              <option value="supplier">مورد</option>
              <option value="both">عميل ومورد</option>
            </select>
          </label>
          <Field label="ملاحظات (اختياري)" name="notes" />
        </div>
        <div className="form-actions">
          <button className="btn btn-gold" disabled={busy}>
            <Plus size={16} /> إضافة الطرف
          </button>
        </div>
      </form>

      <div className="toolbar">
        <div className="search-box">
          <Search size={17} />
          <input
            aria-label="بحث العملاء والموردين"
            className="input"
            placeholder="بحث بالاسم أو رقم الهاتف…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="invoice-type-tabs">
          {(
            [
              ["all", "الكل"],
              ["customer", "العملاء"],
              ["supplier", "الموردون"],
              ["both", "عملاء وموردون"],
            ] as ["all" | Person["type"], string][]
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className={`btn btn-sm ${type === value ? "btn-gold" : "btn-muted"}`}
              onClick={() => setType(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {shown.length ? (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>الاسم</th>
                <th>الهاتف</th>
                <th>النوع</th>
                <th>الفواتير</th>
                <th>الحساب</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => onOpen(p.id)}
                  style={{ cursor: "pointer" }}
                >
                  <td>
                    <strong>{p.name}</strong>
                  </td>
                  <td className="num">{p.phone}</td>
                  <td>
                    <span className="chip">{personTypeLabels[p.type]}</span>
                  </td>
                  <td className="num">{p.invoices_count ?? 0}</td>
                  <td>
                    <button
                      className="btn btn-muted btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpen(p.id);
                      }}
                    >
                      <ReceiptText size={14} /> كشف الحساب
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={Contact}
          title="لا يوجد عملاء أو موردون"
          text="أضف أول عميل أو مورد من النموذج أعلاه لعرض كشف حسابه."
        />
      )}

      {statement && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true">
            <header className="modal-head">
              <div>
                <p className="eyebrow">
                  كشف حساب · {personTypeLabels[statement.person.type]}
                </p>
                <h2>{statement.person.name}</h2>
                <p className="text-muted" style={{ margin: "6px 0 0" }}>
                  <Phone size={13} /> {statement.person.phone}
                </p>
              </div>
              <button
                aria-label="إغلاق"
                className="close-btn"
                onClick={onClose}
              >
                <X size={18} />
              </button>
            </header>
            <div className="modal-body">
              <form className="card card-pad form-section" onSubmit={(event) => { event.preventDefault(); onVoucher({ type: voucherType, person_id: statement.person.id, currency: voucherCurrency, cashbox: voucherCurrency, amount: voucherAmount, exchange_rate: voucherRate, notes: `سند ${voucherType === "receipt" ? "قبض" : "دفع"} للطرف ${statement.person.name}` }); setVoucherAmount(0); }}><h3>سند قبض / دفع</h3><div className="form-grid"><label className="field"><span>نوع السند</span><select className="input" value={voucherType} onChange={(e) => setVoucherType(e.target.value as "receipt" | "payment")}><option value="receipt">سند قبض</option><option value="payment">سند دفع</option></select></label><label className="field"><span>العملة والصندوق</span><select className="input" value={voucherCurrency} onChange={(e) => setVoucherCurrency(e.target.value as "SYP" | "USD")}><option value="SYP">صندوق الليرة السورية</option><option value="USD">صندوق الدولار</option></select></label><Field label="المبلغ" name="voucher-amount" type="number" value={String(voucherAmount)} onChange={(e) => setVoucherAmount(Number(e.target.value))} required /><Field label="سعر الصرف" name="voucher-rate" type="number" value={String(voucherRate)} onChange={(e) => setVoucherRate(Number(e.target.value))} required /></div><button className="btn btn-gold" disabled={busy || voucherAmount <= 0}>تسجيل السند</button></form>
              <div
                className="stats-grid"
                style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}
              >
                <div className="card cashbox-card">
                  <span>إجمالي المبيعات</span>
                  <strong>{money(statement.summary.sales_usd)}</strong>
                </div>
                <div className="card cashbox-card">
                  <span>إجمالي المشتريات</span>
                  <strong>{money(statement.summary.purchases_usd)}</strong>
                </div>
                <div className="card cashbox-card">
                  <span>الرصيد الصافي</span>
                  <strong>{money(statement.summary.balance_usd)}</strong>
                </div>
              </div>
              {statement.summary.balances && <div className="stats-grid" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))", marginTop: 10 }}><div className="card cashbox-card"><span>رصيد الليرة السورية</span><strong>{statement.summary.balances.SYP.toLocaleString("ar-SY")} ل.س</strong></div><div className="card cashbox-card"><span>رصيد الدولار</span><strong>{statement.summary.balances.USD.toLocaleString("en-US")} $</strong></div></div>}
              {statement.invoices.length ? (
                <div className="card table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>التاريخ</th>
                        <th>النوع</th>
                        <th>رقم الفاتورة</th>
                        <th>الإجمالي</th>
                        <th>بالدولار</th>
                        <th>الرصيد الجاري</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...statement.invoices].reverse().map((invoice) => (
                        <tr key={invoice.id}>
                          <td>
                            {new Date(invoice.created_at).toLocaleDateString(
                              "ar-SY",
                            )}
                          </td>
                          <td>{invoiceTypeLabels[invoice.type]}</td>
                          <td>{invoice.invoice_number || `#${invoice.id}`}</td>
                          <td className="num">
                            {invoice.total} {invoice.currency}
                          </td>
                          <td className="num money">
                            {money(invoice.total_usd)}
                          </td>
                          <td className="num money">
                            {money(invoice.running_balance_usd)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  icon={ReceiptText}
                  title="لا توجد فواتير لهذا الطرف"
                  text="اربطه بفاتورة مبيعات أو شراء من صفحة الفواتير ليظهر كشف حسابه كاملًا."
                />
              )}
              {!!statement.vouchers?.length && <div className="card table-wrap" style={{ marginTop: 14 }}><table><thead><tr><th>التاريخ</th><th>السند</th><th>المرجع</th><th>المبلغ</th><th>الحالة</th></tr></thead><tbody>{statement.vouchers.map((voucher) => <tr key={voucher.id}><td>{new Date(voucher.created_at).toLocaleDateString("ar-SY")}</td><td>{voucher.type === "receipt" ? "سند قبض" : "سند دفع"}</td><td>{voucher.reference}</td><td>{voucher.amount} {voucher.currency}</td><td>{voucher.invoice_id ? `فاتورة #${voucher.invoice_id}` : "على الحساب"}</td></tr>)}</tbody></table></div>}
            </div>
            <footer className="modal-foot">
              <span className="print-status">
                {statement.summary.invoice_count} فاتورة
              </span>
              <button className="btn btn-muted" onClick={onClose}>
                إغلاق
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}

type InvoiceKind = "purchase" | "sale" | "purchase_return" | "sale_return";
type InvoiceLineDraft = { inventory_item_id: number; quantity: number; unit_price: number; sale_price: number };

function AccountingWorkspace({
  parts,
  invoices,
  people,
  busy,
  onSave,
}: {
  parts: Part[];
  invoices: AccountingInvoice[];
  people: Person[];
  busy: boolean;
  onSave: (type: InvoiceKind, payload: unknown) => void;
}) {
  const [kind, setKind] = useState<InvoiceKind>("purchase");
  const [counterparty, setCounterparty] = useState("");
  const [personId, setPersonId] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [currency, setCurrency] = useState<"USD" | "SYP">("USD");
  const [rate, setRate] = useState(1);
  const [originalId, setOriginalId] = useState("");
  const [lines, setLines] = useState<InvoiceLineDraft[]>([
    { inventory_item_id: parts[0]?.id || 0, quantity: 1, unit_price: Number(parts[0]?.unit_cost || 0), sale_price: Number(parts[0]?.sale_price || 0) },
  ]);
  const isReturn = kind.endsWith("_return");
  const isSupply = kind.startsWith("purchase");
  const originalType = kind === "purchase_return" ? "purchase" : "sale";
  const originals = invoices.filter((i) => i.type === originalType);
  const allowedPeople = people.filter((p) =>
    isSupply ? p.type !== "customer" : p.type !== "supplier",
  );
  const total = lines.reduce((sum, line) => sum + line.quantity * line.unit_price, 0);

  const selectKind = (next: InvoiceKind) => {
    setKind(next);
    setOriginalId("");
    setPersonId("");
    setCounterparty("");
    setLines([{ inventory_item_id: parts[0]?.id || 0, quantity: 1, unit_price: Number(parts[0]?.[next === "sale" || next === "sale_return" ? "sale_price" : "unit_cost"] || 0), sale_price: Number(parts[0]?.sale_price || 0) }]);
  };

  const setProduct = (index: number, itemId: number) => {
    const item = parts.find((p) => p.id === itemId);
    setLines((current) => current.map((line, i) => i === index ? {
      ...line,
      inventory_item_id: itemId,
      unit_price: Number(item?.[kind === "sale" || kind === "sale_return" ? "sale_price" : "unit_cost"] || 0),
      sale_price: Number(item?.sale_price || 0),
    } : line));
  };

  const loadOriginal = (id: string) => {
    setOriginalId(id);
    const original = invoices.find((i) => i.id === Number(id));
    setPersonId(original?.person_id ? String(original.person_id) : "");
    setCounterparty(original?.counterparty_name || "");
    if (original?.lines?.length) {
      setLines(original.lines.map((line) => ({
        inventory_item_id: line.inventory_item_id,
        quantity: line.quantity,
        unit_price: Number(line.unit_price),
        sale_price: Number(parts.find((part) => part.id === line.inventory_item_id)?.sale_price || 0),
      })));
    }
  };

  return (
    <div className="form-section">
      <section className="card card-pad">
        <p className="eyebrow">المحاسبة</p>
        <h2 className="card-title" style={{ fontSize: 22 }}>الفواتير المعتمدة</h2>
        <div className="invoice-type-tabs">
          {([
            ["purchase", "فاتورة شراء"],
            ["sale", "فاتورة مبيعات"],
            ["purchase_return", "إرجاع مشتريات"],
            ["sale_return", "إرجاع مبيعات"],
          ] as [InvoiceKind, string][]).map(([value, label]) => (
            <button key={value} type="button" className={`btn btn-sm ${kind === value ? "btn-gold" : "btn-muted"}`} onClick={() => selectKind(value)}>
              {label}
            </button>
          ))}
        </div>
      </section>
      <form className="card card-pad form-section" onSubmit={(event) => {
        event.preventDefault();
        onSave(kind, {
          invoice_number: invoiceNumber || null,
          counterparty_name: counterparty || null,
          person_id: personId ? Number(personId) : null,
          currency,
          exchange_rate: Number(rate),
          ...(isReturn ? { original_invoice_id: Number(originalId) } : {}),
          items: lines,
        });
      }}>
        <div className="form-grid">
          <PersonPicker
            label={isSupply ? "اسم المورد" : "اسم العميل"}
            name="counterparty"
            people={allowedPeople}
            value={counterparty}
            placeholder="ابحث بالاسم أو رقم الهاتف…"
            onSelect={(person, text) => {
              setCounterparty(text);
              setPersonId(person ? String(person.id) : "");
            }}
            required
          />
          <Field label="رقم الفاتورة" name="invoice_number" value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
          <label className="field"><span>العملة</span><select className="input" value={currency} onChange={(e) => setCurrency(e.target.value as "USD" | "SYP")}><option value="USD">دولار أمريكي</option><option value="SYP">ليرة سورية</option></select></label>
          <Field label="سعر الدولار اليوم" name="exchange_rate" type="number" value={String(rate)} onChange={(e) => setRate(Number(e.target.value))} required />
        </div>
        {isReturn && <label className="field"><span>الفاتورة الأصلية</span><select className="input" value={originalId} onChange={(e) => loadOriginal(e.target.value)} required><option value="">اختر الفاتورة الأصلية</option>{originals.map((invoice) => <option key={invoice.id} value={invoice.id}>#{invoice.id} · {invoice.counterparty_name || "بدون اسم"} · {invoice.total} {invoice.currency}</option>)}</select></label>}
        <div className="invoice-lines">
          {lines.map((line, index) => (
            <div className="invoice-line" key={`${index}-${line.inventory_item_id}`}>
              <label className="field"><span>المادة</span><select className="input" value={line.inventory_item_id} onChange={(e) => setProduct(index, Number(e.target.value))}>{parts.map((part) => <option key={part.id} value={part.id}>{part.name} · {part.sku}</option>)}</select></label>
              <Field label="الكمية" name={`qty-${index}`} type="number" min="1" value={String(line.quantity)} onChange={(e) => setLines((current) => current.map((x, i) => i === index ? { ...x, quantity: Number(e.target.value) } : x))} required />
              <Field label="السعر الإفرادي" name={`price-${index}`} type="number" value={String(line.unit_price)} onChange={(e) => setLines((current) => current.map((x, i) => i === index ? { ...x, unit_price: Number(e.target.value) } : x))} required />
              {kind === "purchase" && <Field label="سعر البيع" name={`sale-price-${index}`} type="number" value={String(line.sale_price)} onChange={(e) => setLines((current) => current.map((x, i) => i === index ? { ...x, sale_price: Number(e.target.value) } : x))} required />}
              <strong className="invoice-line-total">{money(line.quantity * line.unit_price)}</strong>
              <button type="button" className="btn btn-danger btn-sm" disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((_, i) => i !== index))}>حذف</button>
            </div>
          ))}
        </div>
        <div className="form-actions"><button type="button" className="btn btn-muted" onClick={() => setLines((current) => [...current, { inventory_item_id: parts[0]?.id || 0, quantity: 1, unit_price: 0, sale_price: Number(parts[0]?.sale_price || 0) }])}><Plus size={15} /> إضافة بند</button></div>
        <div className="invoice-total"><span>إجمالي الفاتورة</span><strong>{money(total)} {currency}</strong></div>
        <button className="btn btn-gold" disabled={busy || !parts.length}><CheckCircle2 size={16} /> اعتماد الفاتورة وتحديث المخزون والصندوق</button>
      </form>
      <section className="card table-wrap"><table><thead><tr><th>النوع</th><th>الطرف</th><th>الإجمالي</th><th>التاريخ</th></tr></thead><tbody>{invoices.slice(0, 30).map((invoice) => <tr key={invoice.id}><td>{invoiceTypeLabels[invoice.type] || invoice.type}</td><td>{invoice.person?.name || invoice.counterparty_name || "-"}</td><td>{invoice.total} {invoice.currency}</td><td>{new Date(invoice.created_at).toLocaleDateString("ar-SY")}</td></tr>)}</tbody></table></section>
    </div>
  );
}

function CashboxPanel({
  cashbox,
  busy,
  onAction,
}: {
  cashbox: Cashbox;
  busy: boolean;
  onAction: (path: string, payload: unknown) => void;
}) {
  const [from, setFrom] = useState<"USD" | "SYP">("USD");
  const [amount, setAmount] = useState(0);
  const [rate, setRate] = useState(0);
  const [category, setCategory] = useState<"expense" | "wage">("expense");
  const [box, setBox] = useState<"USD" | "SYP">("USD");
  const [description, setDescription] = useState("");
  const converted = from === "USD" ? amount * rate : rate ? amount / rate : 0;
  return (
    <div className="form-section">
      <div className="cashbox-grid"><div className="card cashbox-card"><span>صندوق الدولار</span><strong>{cashbox.usd.toFixed(2)} $</strong></div><div className="card cashbox-card"><span>صندوق الليرة السورية</span><strong>{cashbox.syp.toFixed(2)} ل.س</strong></div></div>
      <section className="card card-pad form-section"><h2 className="card-title">مصروف أو أجر فني</h2><div className="form-grid"><label className="field"><span>النوع</span><select className="input" value={category} onChange={(e) => setCategory(e.target.value as "expense" | "wage")}><option value="expense">مصروف</option><option value="wage">أجر فني</option></select></label><label className="field"><span>الصندوق</span><select className="input" value={box} onChange={(e) => setBox(e.target.value as "USD" | "SYP")}><option value="USD">دولار</option><option value="SYP">ليرة سورية</option></select></label><Field label="المبلغ" name="cash-amount" type="number" value={String(amount)} onChange={(e) => setAmount(Number(e.target.value))} required /><Field label="البيان" name="cash-description" value={description} onChange={(e) => setDescription(e.target.value)} required /></div><button className="btn btn-danger" disabled={busy} onClick={() => onAction(`/accounting/cashbox/${category}`, { box, amount, exchange_rate: rate || 1, description })}><Wallet size={16} /> تسجيل الصرف</button></section>
      <section className="card card-pad form-section"><h2 className="card-title">تحويل بين الصندوقين</h2><div className="form-grid"><label className="field"><span>نوع التحويل</span><select className="input" value={from} onChange={(e) => setFrom(e.target.value as "USD" | "SYP")}><option value="USD">من دولار إلى ليرة سورية</option><option value="SYP">من ليرة سورية إلى دولار</option></select></label><Field label="المبلغ المراد تحويله" name="convert-amount" type="number" value={String(amount)} onChange={(e) => setAmount(Number(e.target.value))} required /><Field label="قيمة الدولار اليوم" name="convert-rate" type="number" value={String(rate)} onChange={(e) => setRate(Number(e.target.value))} required /></div><div className="invoice-total"><span>المبلغ الناتج</span><strong>{converted.toFixed(2)} {from === "USD" ? "ل.س" : "$"}</strong></div><button className="btn btn-gold" disabled={busy || amount <= 0 || rate <= 0} onClick={() => onAction("/accounting/cashbox/convert", { from, amount, exchange_rate: rate })}><ArrowLeftRight size={16} /> تنفيذ التحويل</button></section>
    </div>
  );
}

function ProfitPanel({
  report,
  busy,
  onFilter,
}: {
  report: ProfitReport;
  busy: boolean;
  onFilter: (from?: string, to?: string) => void;
}) {
  const [period, setPeriod] = useState("all");
  const revenues = report.revenues;
  const expenses = report.expenses;
  const applyPeriod = (value: string) => {
    setPeriod(value);
    if (value === "all") return onFilter();
    const today = new Date();
    const end = today.toISOString().slice(0, 10);
    const start = value === "today"
      ? end
      : new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
    onFilter(start, end);
  };
  const revenueRows = [
    ["مبيعات القطع", revenues?.sales.total ?? report.sales_revenue, revenues?.sales.count ?? 0],
    ["إيرادات الإصلاحات", revenues?.repairs.total ?? report.repair_revenue, revenues?.repairs.count ?? 0],
  ] as const;
  const expenseRows = [
    ["تكلفة القطع المباعة", expenses?.sold_goods_cost ?? report.sales_cost],
    ["تكلفة قطع الإصلاح", expenses?.repair_parts_cost ?? report.repair_parts_cost],
    ["المصاريف والأجور", expenses?.operating ?? report.expenses_and_wages],
  ] as const;
  return (
    <div className="form-section">
      <section className="card card-pad profit-header">
        <div>
          <p className="eyebrow">خاص بالAdmin · ملخص الدخل</p>
          <h2 className="card-title" style={{ fontSize: 22 }}>الإيرادات والمصروفات والربح الصافي</h2>
          <p className="text-muted">هذه الشاشة توضح ما دخل فعليًا وما تم خصمه للوصول إلى الربح الصافي.</p>
        </div>
        <label className="field profit-period"><span>الفترة</span><select className="input" value={period} onChange={(e) => applyPeriod(e.target.value)} disabled={busy}><option value="all">كل الفترات</option><option value="month">هذا الشهر</option><option value="today">اليوم</option></select></label>
      </section>
      <section className="card card-pad net-profit-card">
        <span>الربح الصافي</span>
        <strong>{money(report.net_profit)}</strong>
        <small>الإيرادات − تكلفة البضاعة − قطع الإصلاح − المصاريف والأجور</small>
      </section>
      <div className="income-summary-grid">
        <section className="card card-pad income-section revenue-section">
          <div className="income-section-title"><TrendingUp size={19} /><h3>الإيرادات</h3></div>
          {revenueRows.map(([label, value, count]) => <div className="income-row" key={label}><span>{label}<small>{count} عملية</small></span><strong>{money(value)}</strong></div>)}
          <div className="income-total"><span>إجمالي الإيرادات</span><strong>{money((revenues?.sales.total ?? report.sales_revenue) + (revenues?.repairs.total ?? report.repair_revenue))}</strong></div>
        </section>
        <section className="card card-pad income-section expense-section">
          <div className="income-section-title"><Wallet size={19} /><h3>المصروفات والتكاليف</h3></div>
          {expenseRows.map(([label, value]) => <div className="income-row" key={label}><span>{label}</span><strong>{money(value)}</strong></div>)}
          <div className="income-row cash-note"><span>مشتريات المخزون <small>تدفق نقدي، لا تخصم من الربح حتى البيع</small></span><strong>{money(expenses?.inventory_purchases_cash ?? 0)}</strong></div>
          <div className="income-total"><span>إجمالي التكاليف المؤثرة</span><strong>{money((expenses?.sold_goods_cost ?? report.sales_cost) + (expenses?.repair_parts_cost ?? report.repair_parts_cost) + (expenses?.operating ?? report.expenses_and_wages))}</strong></div>
        </section>
      </div>
      <section className="card card-pad">
        <div className="card-head" style={{ padding: 0, border: 0 }}><h3 className="card-title">تفصيل المصروفات والأجور</h3></div>
        {expenses?.details?.length ? <div className="income-details">{expenses.details.map((item, index) => <div className="income-row" key={`${item.date}-${index}`}><span>{item.description || item.category}<small>{item.category} · {new Date(item.date).toLocaleDateString("ar-SY")}</small></span><strong>{money(item.amount)}</strong></div>)}</div> : <p className="text-muted">لا توجد مصروفات أو أجور ضمن الفترة المحددة.</p>}
      </section>
    </div>
  );
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("تعذر قراءة ملف الشعار"));
    reader.readAsDataURL(file);
  });
}

function DeliveredArchiveModal({
  count,
  onClose,
  onReceipt,
}: {
  count: number;
  onClose: () => void;
  onReceipt: (id: number) => void;
}) {
  type ArchiveTicket = Ticket & { delivered_at?: string | null; desk?: { name: string } | null; technician?: { name: string } | null };
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<ArchiveTicket[]>([]);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      setLoading(true);
      const searchParam = query.trim() ? `&search=${encodeURIComponent(query.trim())}` : "";
      void api<{ data: ArchiveTicket[]; current_page: number; last_page: number }>(`/tickets/delivered-archive?page=${page}${searchParam}`, "GET", undefined, false, controller.signal)
        .then((result) => { if (!controller.signal.aborted) { setRows(result.data); setLastPage(result.last_page); } })
        .catch((e) => { if (!controller.signal.aborted) console.error(e); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 250);
    return () => clearTimeout(timer);
  }, [query, page]);

  return <div className="modal-backdrop archive-backdrop"><section className="modal delivered-archive-modal" role="dialog" aria-modal="true">
    <header className="modal-head"><div><p className="eyebrow">الأرشيف</p><h2>تم التسليم <span className="chip num">{count}</span></h2></div><button className="close-btn" onClick={onClose} aria-label="إغلاق"><X size={18} /></button></header>
    <div className="modal-body"><div className="search-box archive-search"><Search size={17} /><input className="input" autoFocus placeholder="ابحث برقم الطلب أو العميل أو الهاتف أو الجهاز أو IMEI أو الكود…" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} /></div>
      {loading ? <div className="kanban-empty">جاري البحث…</div> : rows.length ? <div className="archive-list">{rows.map((ticket) => <article className="archive-row" key={ticket.id}><div><strong>#{ticket.id} · {ticket.customer_name}</strong><span>{ticket.brand} {ticket.model} · {ticket.customer_phone}</span><small>{ticket.delivered_at ? new Date(ticket.delivered_at).toLocaleString("ar-SY") : "—"} · {ticket.technician?.name || "—"}{ticket.desk?.name ? ` · ${ticket.desk.name}` : ""}</small></div><div className="archive-row-side"><strong>{money(Number(ticket.estimated_cost) + Number(ticket.parts_cost))}</strong><code>{ticket.security_code || "••••"}</code><div><button className="btn btn-muted btn-sm" onClick={() => onReceipt(ticket.id)}><Printer size={14} /> إيصال</button>{ticket.tracking_url && <a className="btn btn-muted btn-sm" href={internalTrackingUrl(ticket.tracking_url, ticket.tracking_path)} target="_blank" rel="noopener noreferrer"><QrCode size={14} /> تتبع</a>}</div></div></article>)}</div> : <div className="kanban-empty">لا توجد نتائج مطابقة.</div>}
      {lastPage > 1 && <div className="archive-pagination"><button className="btn btn-muted btn-sm" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>السابق</button><span>صفحة {page} من {lastPage}</span><button className="btn btn-muted btn-sm" disabled={page >= lastPage} onClick={() => setPage((value) => value + 1)}>التالي</button></div>}
    </div>
  </section></div>;
}

function TicketKanbanCard({
  ticket,
  onOpen,
}: {
  ticket: Ticket;
  onOpen: (ticket: Ticket) => void;
}) {
  const closed = ticket.status === "delivered" || ticket.status === "cancelled";
  const missing = ticket.missing_parts?.length || 0;
  return (
    <button className="kanban-ticket card-hover" data-status={ticket.status} onClick={() => onOpen(ticket)}>
      <div className="kanban-ticket-top">
        <span className="ticket-ref">#{ticket.id}</span>
        <span className={`badge status-${ticket.status}`}>{labels[ticket.status]}</span>
      </div>
      <strong className="kanban-ticket-customer"><User size={14} /> {ticket.customer_name}</strong>
      <span className="kanban-ticket-device">{ticket.brand} {ticket.model}</span>
      <div className="kanban-ticket-meta">
        <code>{ticket.security_code || "••••"}</code>
        {ticket.desk_id ? <span>طاولة {ticket.desk_id}</span> : null}
      </div>
      {ticket.status === "awaiting_parts" && <div className="kanban-ticket-alert"><Package size={13} /> {missing ? `${missing} قطعة ناقصة` : "بانتظار توفر القطع"}<span>مؤقت متوقف</span></div>}
      {ticket.status === "in_repair" && <div className="kanban-ticket-timer"><Countdown due={ticket.delivery_due_at} status={ticket.status} pausedSeconds={ticket.timer_remaining_seconds} /></div>}
      {!closed && ticket.status !== "in_repair" && <span className="kanban-ticket-action">فتح التفاصيل ←</span>}
    </button>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  accent,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <div className="card stat-card">
      <div className="stat-ico">
        <Icon size={20} />
      </div>
      <div className="stat-body">
        <p className="stat-label">{label}</p>
        <strong className={`stat-value ${accent ? "is-accent" : ""}`}>
          {value}
        </strong>
        {hint && <p className="stat-hint">{hint}</p>}
      </div>
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  text,
}: {
  icon: LucideIcon;
  title: string;
  text?: string;
}) {
  return (
    <div className="empty-state">
      <div className="empty-ico">
        <Icon size={26} />
      </div>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
    </div>
  );
}

function secondsUntil(due: string | null): number {
  return due ? Math.max(0, Math.floor((Date.parse(due) - Date.now()) / 1000)) : 0;
}

function RepairWarning({ due }: { due: string }) {
  const [seconds, setSeconds] = useState(() => secondsUntil(due));
  useEffect(() => {
    const timer = setInterval(() => setSeconds(secondsUntil(due)), 1000);
    return () => clearInterval(timer);
  }, [due]);
  if (seconds <= 0 || seconds > 600) return null;
  return (
    <div className="alert alert-warning">
      <AlertTriangle size={17} />
      اقترب موعد انتهاء الإصلاح — تبقى أقل من 10 دقائق.
    </div>
  );
}

