/**
 * The one note a PayPal site's owner gets when a payment has been unfinished for a day (worker/payments/finish.ts). Plain text, template
 * wording for the owner to approve (listed in the PR). Import-free: the Worker bundles it. Visitor text appears only as plain text.
 */
export function stuckPaymentEmail(v: { order: string; what: string; who: string; paid: boolean }): { subject: string; text: string } {
  return {
    subject: "Action needed: a PayPal payment is not finished",
    text: [
      v.paid
        ? "Someone paid with PayPal, but a step after the payment (an email, the Sheet or the calendar) has not worked for a day. I keep trying for three days."
        : "Someone came back from PayPal to pay, but a day later PayPal has not said the payment is complete. It may be pending, or it may not have gone through. Nothing has been sent to them.",
      "",
      `What: ${v.what}`,
      `Who: ${v.who}`,
      `PayPal order: ${v.order}`,
      "",
      "Look for the payment in PayPal (Activity, by name, date and amount). If it is there, make sure they have what they paid for, or refund it. If it is pending, accept it or wait; it is delivered by itself within 15 minutes of completing.",
    ].join("\n"),
  };
}
