import { ChevronDown } from "lucide-react";

const faqs = {
  history: [
    { question: "What is shown in Payment History?", answer: "Payment History shows your order number, products, payment method, recorded amount, status and date and time when available. Select a record to view its order details." },
    { question: "What do the payment statuses mean?", answer: "Pending means payment confirmation is awaited. Confirmed means the order payment is recorded as confirmed. Failed means payment was unsuccessful, and Refunded means the order is marked as refunded." },
    { question: "Why can the recorded amount differ from the order total?", answer: "Pending or failed payments may have no recorded charge. Payments in test mode do not charge real money, and a refund amount may not be verified. The order total is shown separately for reference." },
    { question: "How can I find a particular payment?", answer: "Choose a payment status, select a date and time range in India Standard Time (IST), or use both filters. Clear filters restores the full list of recorded payments." },
    { question: "What should I do if my payment is pending or failed?", answer: "Check the order details and your payment provider's transaction record before attempting another payment. Contact Customer Support with your order number if the status does not match your provider's record." },
    { question: "How can I check a refund?", answer: "A refunded status is shown when recorded against your order. Check your original payment provider for the actual refund amount and settlement; contact Customer Support if you need help." },
  ],
  upi: [
    { question: "What is a UPI ID?", answer: "A UPI ID is a payment address linked to your UPI account, such as name@bank. It is different from your mobile number, UPI PIN and bank account number." },
    { question: "Why should I save a UPI ID?", answer: "Saving a UPI ID keeps the address available in your account for future use. It does not verify your bank account, authorize a payment or deduct money." },
    { question: "Can I add more than one UPI ID?", answer: "Yes. You can save up to 10 different UPI IDs. Duplicate addresses are not allowed." },
    { question: "How can I change or remove a saved UPI ID?", answer: "Select Edit next to the saved address to update it, or Remove to delete it from your saved list. This does not change past payments or close your UPI account." },
    { question: "Is my UPI PIN stored?", answer: "No. Only the UPI address is saved to your customer account. Never share a UPI PIN, OTP or bank password with anyone." },
    { question: "Can I make a real payment using a saved UPI ID?", answer: "Not yet. Online payments are currently in test mode. Saving an address does not enable real transactions until a secure payment gateway is integrated." },
  ],
  cards: [
    { question: "Why is the Add Card option unavailable?", answer: "Card saving will be enabled after a secure payment gateway with card tokenization is integrated. Until then, card details cannot be added to your account." },
    { question: "What is card tokenization?", answer: "Tokenization replaces sensitive card details with a secure reference provided by the payment gateway. It allows a saved card to be recognized without storing its full number in our application." },
    { question: "Will my full card number or CVV be stored?", answer: "No. This account does not store full card numbers or CVVs. Never send your CVV, PIN or OTP to Customer Support." },
    { question: "Will I be able to remove a saved card?", answer: "Yes, once card saving is supported by the payment gateway, you will be able to manage and remove saved cards. Removing a saved card will not cancel previous orders or payments." },
    { question: "Does saving a card automatically charge me?", answer: "No. Saving a card and authorizing a payment are separate actions. Real payments will require the secure payment process when gateway integration is complete." },
  ],
} as const;

export function PaymentFaqs({ section }: { section: keyof typeof faqs }) {
  return (
    <section data-payment-faq={section} className="max-w-3xl mt-8 pt-5 border-t border-outline-variant">
      <h3 className="font-headline font-semibold text-primary mb-3">FAQs</h3>
      <div className="divide-y divide-outline-variant">
        {faqs[section].map(({ question, answer }) => (
          <details key={question} className="group py-3">
            <summary className="list-none flex items-center justify-between gap-3 cursor-pointer text-sm font-semibold text-primary [&::-webkit-details-marker]:hidden">
              {question}
              <ChevronDown className="w-4 h-4 shrink-0 group-open:rotate-180 transition-transform" aria-hidden="true" />
            </summary>
            <p className="text-sm text-on-surface-variant mt-2 leading-relaxed">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
