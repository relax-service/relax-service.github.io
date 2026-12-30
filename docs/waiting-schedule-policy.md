# Waiting schedule interpretation — standard policy contract

## Scope
The public cards render waiting slots from the catalog. A waiting event spanning
multiple dates does not, by itself, prove continuous or repeating availability.
No calendar events are inserted, updated or deleted by this display logic.

## Canonical configuration (proposed next producer migration)
One private Counselors master row per consultant. Add these optional fields after
the current final field, without moving existing columns:

- U: waitingScheduleMode — `continuous` or `daily-window`.
- V: waitingWindowStart — JST HH:mm, required only for daily-window.
- W: waitingWindowEnd — JST HH:mm, required only for daily-window.

Blank mode with blank times means continuous for compatibility. The onboarding
workflow records the confirmed interpretation. Do not infer a repeating window
from a long event, an occupational category, payment approval or a default.
An ambiguous multi-day event requires confirmation; do not overwrite Calendar.
An administrator may choose continuous explicitly. A start equal to the end is
invalid; use continuous when 24-hour coverage is intended.

The current deployed producer must be read back and versioned before editing;
a historical code copy is not sufficient proof of its implementation.
Extend its bounded read from the currently used range to at least W, validate
the header names and values, and publish ONLY an allowlisted object
`waitingSchedule: {mode: "continuous"}` or
`waitingSchedule: {mode: "daily-window", startLocal: "HH:mm", endLocal: "HH:mm"}`.
Do not publish raw Calendar IDs, email, telephone, unrelated master columns,
or arbitrary data from the spreadsheet. Invalid rows must not display/purchase
while their owner is being asked to correct the policy. Preserve existing
approval, receipt, price, seven-day, cache, and security checks.

## Transition plan
1. Apply the common consumer without changing the producer or calendar. An
   explicitly configured registry fallback retains the currently approved
   nightly interpretation; all other consultants retain continuous by default.
2. Acquire the current producer source; in isolation add the allowlisted
   object above and verify old and new response schemas, malformed data,
   cache expiry, and unchanged other approved cards.
3. Populate the confirmed policy in the private master only after approval;
   deploy the producer, read back its public JSON and confirm all LPs.
4. Remove only the registry fallback after the authoritative catalog policy
   is verified. A catalog policy takes precedence during the rollout;
   malformed explicit policy fails closed for that consultant.
5. Future onboarding uses the private master only, without editing LP source
   per consultant. This is not yet a deployed producer migration.

## Consumer semantics
- Continuous (default) preserves one continuous event exactly.
- Daily-window uses the explicitly confirmed daily clocks, UTC arithmetic
  shifted to JST, and matching event boundary clocks. Only matching long
  envelopes are split. Ambiguous long envelopes are excluded; standalone
  events shorter than a day remain literal. Do not append a night beginning
  on the envelope's final overnight end date.
- Apply the existing current time and seven-day start limit after expansion;
  remove exact duplicate windows for daily mode; keep the same 12-slot cap.
- No change to Stripe, initial eligibility, notification, calendar data,
  account access, or other counselor settings by the consumer.

Run `node tests/nightly-waiting-display.cjs` and existing offline shared-card
and menu-version regression scripts before deployment.
