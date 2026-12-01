/**
 * The wording of the booking emails (booking design R11, R12, R13). Plain text only, first person singular, template
 * wording for the owner to approve (listed in the PR). Import-free: the Worker bundles it. Money, dates and times arrive
 * already written by the code that knows the currency and the business's zone. Visitor text (name, notes) is passed in
 * as values and appears only as plain text. The owner's own words (policy, how to change a booking) come from
 * src/content/booking.json.
 */

import { capitalised } from "../booking/unit.ts";
import { payWords, type PayWords } from "../payments/words.ts";

export type Facts = {
  business: string;
  service: string;
  reference: string;
  party: number;
  /** What the service counts, when the owner named it ("ring"); null or missing counts people. */
  unit?: { one: string; many: string } | null;
  /** One line per session, like "Session 1 of 2: Tuesday, December 1, 2026, 9:00 AM". A single session has just the time. */
  sessions: string[];
  /** "Central Standard Time": every time in the email is in it. */
  zoneName: string;
  /** "$112.50", or "" when nothing was paid online. */
  paid: string;
  /** "$337.50", or "" when nothing is due later. */
  dueLater: string;
  item: string | null;
  /** A gift certificate that paid some of it. `paid` is what it paid, `card` what the card paid ("" when nothing), `left` what it has left, `ending` the last four characters of its code and `code` all of it (only the owner's emails use that). Missing: no certificate, and every email is as it always was. */
  certificate?: { paid: string; ending: string; code: string; left: string; card: string } | null;
};

export type Person = { name: string; email: string; phone: string };

const sessionsBlock = (v: Facts): string => v.sessions.join("\n");
const partyLine = (v: Facts): string[] => (v.party > 1 ? [v.unit ? `${capitalised(v.unit.many)}: ${v.party}` : `Party size: ${v.party}`] : []);
type Reader = "visitor" | "owner";
/** The visitor sees the last four characters of the code, the owner all of it. */
const certificateLines = (v: Facts, reader: Reader): string[] =>
  v.certificate
    ? [`Paid by gift certificate (${reader === "owner" ? v.certificate.code : `ending ${v.certificate.ending}`}): ${v.certificate.paid}`, ...(v.certificate.card ? [`Paid by card: ${v.certificate.card}`] : []), `Left on the certificate: ${v.certificate.left}`]
    : [];
const moneyLines = (v: Facts, reader: Reader): string[] =>
  v.certificate ? [...certificateLines(v, reader), ...(v.dueLater ? [`Still to pay: ${v.dueLater}`] : [])] : [...(v.paid ? [`Paid now: ${v.paid}`] : []), ...(v.dueLater ? [`Still to pay: ${v.dueLater}`] : [])];
const itemLine = (v: Facts): string[] => (v.item ? [`For: ${v.item}`] : []);

const detailsBlock = (v: Facts, reader: Reader): string => [`${v.service}`, sessionsBlock(v), ...partyLine(v), ...moneyLines(v, reader), ...itemLine(v), `Reference: ${v.reference}`].join("\n");

/** What the owner does to put a certificate's value back when the booking cannot go ahead, where its balance is kept. */
const putBack = (v: Facts, pay: PayWords): string => (v.certificate ? `The gift certificate paid ${v.certificate.paid} of it. If the booking cannot go ahead, put ${v.certificate.paid} back on certificate ${v.certificate.code} (${pay.giveBackPlace}), or refund it.` : "");

/** The visitor's first sentence: true for a card only, a card and a certificate, and a certificate only. */
function paidSentence(v: Facts, ending: string): string {
  const c = v.certificate;
  if (!c) return v.paid ? `Thank you. Your payment of ${v.paid} went through and ${ending}.` : `Thank you. ${ending[0]?.toUpperCase()}${ending.slice(1)}.`;
  return c.card ? `Thank you. Your payment of ${c.card} went through, I have taken ${c.paid} from your gift certificate, and ${ending}.` : `Thank you. I have taken ${c.paid} from your gift certificate, and ${ending}.`;
}

function waitingSentence(v: Facts): string {
  const c = v.certificate;
  if (!c) return `Thank you. Your payment${v.paid ? ` of ${v.paid}` : ""} went through, but I could not confirm your time automatically.`;
  return c.card ? `Thank you. Your payment of ${c.card} went through and I have taken ${c.paid} from your gift certificate, but I could not confirm your time automatically.` : `Thank you. I have taken ${c.paid} from your gift certificate, but I could not confirm your time automatically.`;
}

export const bookingEmails = {
  /** On the thank-you page: what the certificate paid (the last four characters of its code) and what is left on it. */
  certificateLine: (paid: string, ending: string, left: string): string => `${paid} from gift certificate ending ${ending}, ${left} left on it`,
  /** In brackets on Stripe's line when a certificate paid part, because the figure is then not the price. */
  restAfterCertificate: "the rest after your gift certificate",

  /** To the visitor when the calendar holds their time. The calendar file is attached. */
  visitor(v: Facts & { firstName: string; changeWording: string; policy: string }): { subject: string; text: string } {
    const lines = [
      v.firstName ? `Hi ${v.firstName},` : "Hi there,",
      paidSentence(v, `your booking with ${v.business} is confirmed`),
      detailsBlock(v, "visitor"),
      "The attached file will add it to your calendar.",
      v.changeWording,
      v.policy,
      "If anything looks wrong, reply to this email. It comes straight to me.",
      v.business,
    ];
    return { subject: `Your booking with ${v.business}`, text: lines.join("\n\n") };
  },

  /** To the visitor who paid when the time could not be written to the calendar: no confirmation, a promise to be in touch. */
  waiting(v: Facts & { firstName: string; changeWording: string }): { subject: string; text: string } {
    const lines = [
      v.firstName ? `Hi ${v.firstName},` : "Hi there,",
      waitingSentence(v),
      "I will contact you myself about your booking. Please do not book again.",
      detailsBlock(v, "visitor"),
      v.changeWording,
      "If you would like to reach me sooner, reply to this email. It comes straight to me.",
      v.business,
    ];
    return { subject: `Your payment to ${v.business}: I will be in touch about your time`, text: lines.join("\n\n") };
  },

  /** The note to the owner for every booking. `ledger` is one block of lines from `ledgerLines`. */
  owner(v: Facts & Person & { notes: string[]; cameFrom: string; payment: string; visitorState: "sent" | "not-sent"; ledger: string[]; late: boolean; repairedByThanksPage: boolean; mode: string | null }, pay: PayWords = payWords.stripe): { subject: string; text: string } {
    const lines = [
      `New booking: ${v.service} for ${v.name || v.email}`,
      "",
      detailsBlock(v, "owner"),
      "",
      `Name: ${v.name}`,
      `Email: ${v.email}`,
      ...(v.phone ? [`Phone: ${v.phone}`] : []),
      ...(v.notes.length > 0 ? ["", ...v.notes] : []),
      "",
      v.cameFrom,
      `Payment: ${v.payment}`,
      v.visitorState === "sent" ? "Confirmation to the visitor: sent, with a calendar file" : "Confirmation to the visitor: NOT sent yet. I will try again by itself; if it has not arrived, write to them.",
      ...v.ledger,
      ...(v.late ? ["", "This booking was written to the calendar late, after a first attempt failed. Check that the time is right."] : []),
      ...(v.repairedByThanksPage ? ["", "The payment service's notice never arrived, so the visitor's thank-you page finished this booking."] : []),
      "",
      `To change it, move or delete the event in your calendar. Refunds are made in ${pay.name}.`,
      ...(v.certificate ? [`The gift certificate's part does not come back by itself. To give it back, put ${v.certificate.paid} on certificate ${v.certificate.code} (${pay.giveBackPlace}).`] : []),
      ...(v.mode ? ["", `Mode: ${v.mode}`] : []),
    ];
    return { subject: `New booking: ${v.service} for ${v.name || v.email}`, text: lines.join("\n") };
  },

  /** The alert when someone has paid and the calendar does not hold their time. It carries the whole booking, so nothing is lost. */
  alert(v: Facts & Person & { notes: string[]; payment: string; why: "clash" | "failed"; ledger: string[] }, pay: PayWords = payWords.stripe): { subject: string; text: string } {
    const reason =
      v.why === "clash"
        ? "Someone paid, but the time they chose is no longer free: another event is on the calendar then, or their hold was removed. The sessions I could still keep are on your calendar titled CHECK."
        : "Someone paid, but I could not write their time to your calendar (Google did not answer). I will keep trying; you will get a normal booking note if it works.";
    const lines = [
      "ACTION NEEDED: a paid booking needs you.",
      reason,
      "",
      detailsBlock(v, "owner"),
      "",
      `Name: ${v.name}`,
      `Email: ${v.email}`,
      ...(v.phone ? [`Phone: ${v.phone}`] : []),
      ...(v.notes.length > 0 ? ["", ...v.notes] : []),
      "",
      `Payment: ${v.payment}`,
      "They have been told you will contact them about their time.",
      ...v.ledger,
      "",
      v.why === "clash" ? `What to do: write to them to agree a new time, then put it in your calendar. If it cannot work, refund the payment in ${pay.name}.` : "What to do: if this note is the last you hear of it, add the booking to your calendar yourself and write to them.",
      ...(v.certificate ? ["", putBack(v, pay)] : []),
    ];
    return { subject: `ACTION NEEDED: paid booking for ${v.name || v.email}`, text: lines.join("\n") };
  },

  /** Money was taken and the amount does not match what the Worker asked for: nothing is booked. */
  mismatch(v: { amount: string; expected: string; payment: string; certificate?: { paid: string; code: string } | null }, pay: PayWords = payWords.stripe): { subject: string; text: string } {
    return {
      subject: "ACTION NEEDED: a booking payment did not match",
      text: [
        `A payment of ${v.amount} came in for a booking, but I expected ${v.expected}. I have not confirmed any time.`,
        `Payment: ${v.payment}`,
        ...(v.certificate ? [`A gift certificate also paid ${v.certificate.paid} of this booking (code ${v.certificate.code}). I have not given it back. Put it back on the certificate (${pay.giveBackPlace}), or refund it.`] : []),
        `Look at it in ${pay.name} and write to the visitor.`,
      ].join("\n\n"),
    };
  },

  /** What the owner's note says about the ledger. `cells` is the row cell by cell, used only when it could not be saved. */
  ledgerLines(where: "Sheet" | "Pipeline app", state: "saved" | "skipped" | "by-hand", cells: { label: string; value: string }[]): string[] {
    if (state === "saved") return [`${where}: saved`];
    if (state === "skipped") return [`${where}: not saved (this is a preview)`];
    return [`${where}: NOT saved. Please add this row by hand:`, ...cells.map((cell) => `  ${cell.label}: ${cell.value}`)];
  },
};
