import { z } from "zod";
import { canonicalMailbox } from "./single-mailbox";

export type NoticeKind = "withdrawal" | "cancellation";
export type NoticeLocale = "de" | "en";
export function validCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const line = (max: number, min = 1) => z.string().trim().min(min).max(max).refine(value => !/[\r\n\x00]/.test(value));
const base = z.object({
  requestKey: z.uuid(),
  name: line(120,2),
  email: z.string().trim().toLowerCase().email().max(254).refine(value=>canonicalMailbox(value)===value),
  identification: line(254,2),
  contractReference: line(240,3),
  locale: z.enum(["de","en"]),
  website: z.literal("").default(""),
  confirm: z.literal(true)
});
export const withdrawalSchema = base.extend({
  declaration: z.string().trim().min(20).max(3000).refine(value=>!value.includes("\x00"))
}).strict();
export const cancellationSchema = base.extend({
  terminationType: z.enum(["ordinary","extraordinary"]),
  reason: z.string().trim().max(3000).refine(value=>!value.includes("\x00")),
  endDate: z.string().refine(value => value === "" || validCalendarDate(value))
}).strict().refine(value => value.terminationType !== "extraordinary" || value.reason.length >= 2, {message:"Reason required",path:["reason"]});
export type WithdrawalNotice = z.infer<typeof withdrawalSchema>;
export type CancellationNotice = z.infer<typeof cancellationSchema>;
export type ConsumerNotice = WithdrawalNotice | CancellationNotice;

export function noticeReceipt(kind: NoticeKind, data: ConsumerNotice, id: string, submittedAt: string) {
  const en=data.locale==="en";
  const cancellation=kind==="cancellation" && "terminationType" in data ? data : null;
  const title=kind==="withdrawal"?(en?"Receipt of withdrawal":"Eingangsbestätigung des Widerrufs"):(en?"Receipt of cancellation":"Eingangsbestätigung der Kündigung");
  const received=new Date(submittedAt);
  const local=new Intl.DateTimeFormat(en?"en-GB":"de-DE",{dateStyle:"full",timeStyle:"long",timeZone:"Europe/Berlin"}).format(received);
  const text=[
    "Reklaio · "+title,
    (en?"Reference: ":"Vorgangsnummer: ")+id,
    (en?"Submitted / received (server time, Europe/Berlin): ":"Abgabe / Eingang (Serverzeit, Europe/Berlin): ")+local,
    "UTC: "+received.toISOString(),
    (en?"Name: ":"Name: ")+data.name,
    (en?"Confirmation email: ":"Bestätigungs-E-Mail: ")+data.email,
    (en?"Identification: ":"Identifikation: ")+data.identification,
    (en?"Contract: ":"Vertrag: ")+data.contractReference,
    "",
    ...(cancellation ? [
      en?"Declaration submitted by pressing “Cancel now”.":"Erklärung durch Betätigung der Schaltfläche „jetzt kündigen“ abgegeben.",
      (en?"Type: ":"Art: ")+(cancellation.terminationType==="ordinary"?(en?"Ordinary":"Ordentlich"):(en?"Extraordinary":"Außerordentlich")),
      ...(cancellation.reason?[(en?"Reason: ":"Grund: ")+cancellation.reason]:[]),
      (en?"Requested contract end: ":"Gewünschtes Vertragsende: ")+(cancellation.endDate||(en?"Earliest possible date":"Zum frühestmöglichen Zeitpunkt")),
      en?"I hereby cancel the specified contract with Reklaio.":"Hiermit kündige ich den bezeichneten Vertrag gegenüber Reklaio.",
      en?"The requested end date above reflects your declaration. The effective end date must be determined after checking your contract and identity; we will follow up promptly.":"Der angegebene gewünschte Endzeitpunkt entspricht Ihrer Erklärung. Das wirksame Vertragsende wird nach Prüfung von Vertrag und Identität ermittelt; wir melden uns zeitnah."
    ] : [
      en?"Declaration submitted by pressing “Confirm withdrawal”.":"Erklärung durch Betätigung der Schaltfläche „Widerruf bestätigen“ abgegeben.",
      "declaration" in data?data.declaration:""
    ]),
    "",
    en?"Your declaration was received. This confirms receipt, not a decision on its legal effectiveness.":"Ihre Erklärung ist eingegangen. Diese Bestätigung dokumentiert den Eingang, nicht eine Entscheidung über die rechtliche Wirksamkeit.",
    "Reklaio · Kamilunavo"
  ].join("\n");
  return {id,submittedAt:received.toISOString(),title,text};
}
