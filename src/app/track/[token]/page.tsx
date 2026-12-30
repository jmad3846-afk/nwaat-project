"use client";

import { use, useEffect, useMemo, useState } from "react";
import { api, labels, money } from "../../../lib/api";

export const dynamic = "force-dynamic";

type Tracking = {
  reference: string;
  customer_name: string;
  customer_phone: string;
  brand: string;
  model: string;
  status: string;
  repair_type?: "instant" | "standard" | null;
  cost: string;
  remaining_seconds: number | null;
  delivery_due_at?: string | null;
  center: {
    name: string;
    logo?: string | null;
    phone?: string | null;
    whatsapp?: string | null;
    address?: string | null;
    welcome_text?: string | null;
    footer_text?: string | null;
    warranty_notes?: string | null;
    images?: string[];
  };
};

const steps = [
  ["pending_diagnosis", "استلام"],
  ["assigned_to_desk", "مسند"],
  ["in_repair", "إصلاح"],
  ["ready_for_delivery", "جاهز"],
  ["delivered", "تسليم"],
] as const;

function progressIndex(status: string) {
  if (status === "cancelled") return -1;
  const index = steps.findIndex(([value]) => value === status);
  return index < 0 ? 0 : index;
}

function formatRemaining(seconds: number | null) {
  if (seconds === null) return "غير محدد";
  if (seconds <= 0) return "اكتمل الوقت";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours ? `${hours}س ${minutes}د` : `${Math.max(1, minutes)} دقيقة`;
}

function statusIcon(status: string): string {
  switch (status) {
    case "pending_diagnosis":
      return "📥";
    case "assigned_to_desk":
      return "🛠️";
    case "in_repair":
      return "🔧";
    case "ready_for_delivery":
      return "✅";
    case "delivered":
      return "📦";
    case "cancelled":
      return "❌";
    default:
      return "🔍";
  }
}

export default function TrackingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token: trackingToken } = use(params);
  const [data, setData] = useState<Tracking | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let live = true;
    const controller = new AbortController();
    const load = () =>
      api<Tracking>(`/public/track/${encodeURIComponent(trackingToken)}`, "GET", undefined, true, controller.signal)
        .then((next) => {
          if (live) {
            setData(next);
            setError("");
          }
        })
        .catch((e) => {
          if (live && e.name !== "AbortError") setError(e.message);
        });
    void load();
    const refresh = setInterval(load, 15000);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      live = false;
      controller.abort();
      clearInterval(refresh);
      clearInterval(clock);
    };
  }, [trackingToken]);

  const remaining = useMemo(() => {
    if (!data) return null;
    return data.delivery_due_at && data.status === "in_repair"
      ? Math.max(0, Math.floor((Date.parse(data.delivery_due_at) - now) / 1000))
      : data.remaining_seconds ?? null;
  }, [data, now]);

  const phone = data?.center.phone || data?.center.whatsapp;
  const whatsapp = phone ? `https://wa.me/${phone.replace(/\D/g, "")}` : null;
  const activeStep = data ? progressIndex(data.status) : 0;

  return (
    <main className="tracking-page" dir="rtl">
      <section className="tracking-shell">
        <header className="tracking-header">
          <div className="tracking-brand">
            {data?.center.logo ? (
              <img src={data.center.logo} alt={data.center.name} onError={(event) => { event.currentTarget.style.display = "none"; }} />
            ) : (
              <span className="tracking-brand-fallback">ن</span>
            )}
            <div>
              <strong>{data?.center.name || "نواة للصيانة"}</strong>
              <small>بوابة متابعة الصيانة</small>
            </div>
          </div>
          {phone && (
            <div className="tracking-contact">
              <a href={`tel:${phone}`}>اتصال</a>
              {whatsapp && <a href={whatsapp} target="_blank" rel="noreferrer">واتساب</a>}
            </div>
          )}
        </header>

        {error && <div className="tracking-error" role="alert">تعذر تحميل بيانات التتبع. حاول مرة أخرى بعد لحظات.</div>}
        {!data && !error && <div className="tracking-loading">جاري تحميل حالة جهازك…</div>}

        {data && (
          <>
            {/* Center welcome text */}
            {data.center.welcome_text && (
              <p className="tracking-welcome-card">{data.center.welcome_text}</p>
            )}

            {/* Large status badge / headline */}
            <section className={`tracking-hero tracking-status-${data.status}`}>
              <div className="tracking-hero-top">
                <span className={`tracking-status-badge status-${data.status}`}>
                  <span className="tracking-status-icon" aria-hidden="true">{statusIcon(data.status)}</span>
                  {labels[data.status] || data.status}
                </span>
                <span className="tracking-reference">#{data.reference.slice(0, 8)}</span>
              </div>
              <h1 className="tracking-status-headline">{labels[data.status] || data.status}</h1>
              <h2>{data.brand} <span>{data.model}</span></h2>

              {/* Read-only stepper */}
              <div className="tracking-stepper">
                {steps.map(([status, label], index) => (
                  <div
                    className={`tracking-step ${index <= activeStep ? "is-done" : ""} ${index === activeStep ? "is-current" : ""}`}
                    key={`${status}-${label}`}
                  >
                    <i>{index + 1}</i>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Customer essentials */}
            <section className="tracking-customer">
              <div className="tracking-customer-row">
                <small>اسم العميل</small>
                <strong>{data.customer_name}</strong>
              </div>
              <div className="tracking-customer-row">
                <small>رقم الهاتف</small>
                <strong>{data.customer_phone}</strong>
              </div>
            </section>

            {/* Summary */}
            <section className="tracking-summary">
              <div>
                <small>التكلفة الإجمالية</small>
                <strong>{money(data.cost)}</strong>
              </div>
              <div>
                <small>نوع الإصلاح</small>
                <strong>{data.repair_type === "instant" ? "إصلاح فوري" : data.repair_type === "standard" ? "إصلاح عادي" : "يحدد بعد التشخيص"}</strong>
              </div>
              <div className={data.status === "in_repair" ? "tracking-timer-live" : ""}>
                <small>{data.status === "awaiting_parts" ? "الوقت" : "الموعد المتبقي"}</small>
                <strong>{data.status === "awaiting_parts" ? "متوقف — بانتظار قطعة" : formatRemaining(remaining)}</strong>
              </div>
            </section>

            {/* Center Settings content: promotions/offers (offers) */}
            {data.center.warranty_notes && (
              <section className="tracking-card tracking-offers-card">
                <h2>عروض وملاحظات من المركز</h2>
                <p>{data.center.warranty_notes}</p>
              </section>
            )}

            {/* Gallery / banners */}
            {(data.center.images || []).length > 0 && (
              <section className="tracking-gallery">
                <h2>من مركزنا</h2>
                <div>
                  {(data.center.images || []).map((image, index) => (
                    <img
                      key={`${image}-${index}`}
                      src={image}
                      alt=""
                      onError={(event) => {
                        event.currentTarget.parentElement?.removeChild(event.currentTarget);
                      }}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Footer text */}
            {data.center.footer_text && (
              <footer className="tracking-footer-card">{data.center.footer_text}</footer>
            )}

            {/* Address */}
            {data.center.address && (
              <details className="tracking-details">
                <summary>العنوان</summary>
                <p>{data.center.address}</p>
              </details>
            )}
          </>
        )}
      </section>
    </main>
  );
}
