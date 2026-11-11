'use strict';
// Cancellation and fee summary shown word for word on /refund-cancellation and /charges-fees
// ({{FEES_SUMMARY}}). Client compliance, 11.11.2026: the two pages contradicted each other, so
// the shared terms live here once and both pages render the same text.
//
// Every statement below already existed on one of the two pages; nothing was added.
// Open questions for the client are listed in the comments marked CLIENT QUESTION — until
// they are answered, the wording follows the Charges & Fees table (the more conservative one:
// it does not promise a free cancellation the fee table does not give).
const { esc } = require('./util');

function feesSummaryHtml(name) {
  return `
<section class="fees-summary" id="cancellation-and-fees" aria-labelledby="fees-summary-h">
  <h2 id="fees-summary-h">Cancellation and fees at a glance</h2>
  <p class="fees-summary-lead">The same summary appears on our <a href="/refund-cancellation">Refund and Cancellation Policy</a> and our <a href="/charges-fees">Charges and Fees</a> page.</p>
  <ul>
    <li><strong>Currency:</strong> all fees are in US dollars (USD).</li>
    <li><strong>Cancelling a booking:</strong> a cancellation fee applies; the amounts for future credit and for a refund are in the fee table on the <a href="/charges-fees">Charges and Fees</a> page. A refund is possible only if the fare rules allow money back.</li>
    <li><strong>Booking fee:</strong> the booking fee charged for your original reservation is non-refundable.</li>
    <!-- CLIENT QUESTION Q5: is the "post-ticketing service fee" the same charge as "Cancellation With an Agent for a Refund" in the fee table? Its amount is not stated anywhere. -->
    <li><strong>Post-ticketing service fee:</strong> when the airline or supplier rules allow a refund, ${esc(name)} may charge a post-ticketing service fee for each passenger and each ticket. If the supplier does not issue the refund, we return this fee.</li>
    <li><strong>Airline and supplier penalties:</strong> suppliers commonly deduct their own penalties from refunds. These are separate from our fees.</li>
    <!-- CLIENT QUESTION Q6: who sends the money back to the card, the airline or ${esc(name)}? The Terms say "any refund we issue". -->
    <li><strong>Who decides and how long it takes:</strong> we ask the airline or other supplier for a waiver under its rules, and the supplier decides. We cannot promise an exact time frame; from the day we receive your request to the day the credit is posted to your card, the process can take 30 to 60 days.</li>
  </ul>
</section>`;
}

module.exports = { feesSummaryHtml };
