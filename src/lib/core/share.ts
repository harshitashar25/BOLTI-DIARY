export interface AlertShare {
  name: string;
  ward: number | string | null;
  ageDays?: number | null;
  reasons: string[];
}

export function digitsOnly(phone: string): string {
  return (phone || "").replace(/\D/g, "");
}

export function waAlertText(a: AlertShare): string {
  const age = typeof a.ageDays === "number" ? `, ${a.ageDays} दिन` : "";
  return `ख़तरा: ${a.name} (वार्ड ${a.ward ?? "?"})${age}। ${a.reasons.join(", ")}। कृपया देखें। (Bolti Diary demo)`;
}

export function waAlertLink(phone: string, a: AlertShare): string {
  let d = digitsOnly(phone);
  if (d.length === 10) d = `91${d}`;
  return `https://wa.me/${d}?text=${encodeURIComponent(waAlertText(a))}`;
}

export function telLink(phone: string): string {
  return `tel:${digitsOnly(phone)}`;
}
