/**
 * A payment page's id as the browser hands it back: Stripe's own (`cs_test_...`, `cs_live_...`), or for PayPal the reference the
 * Worker made (`pp_` and 32 hex characters, PayPal design P3). Nothing else is ever looked up.
 */
export const SESSION_ID = /^(?:cs_(?:test|live)_[A-Za-z0-9]{1,200}|pp_[0-9a-f]{32})$/;
