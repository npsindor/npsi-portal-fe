// Razorpay Checkout (https://checkout.razorpay.com/v1/checkout.js), loaded only when a member starts a payment.
const SRC = 'https://checkout.razorpay.com/v1/checkout.js';
let loading = null;

export const loadRazorpay = () => {
  if (typeof window !== 'undefined' && window.Razorpay) return Promise.resolve(window.Razorpay);
  if (!loading)
    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SRC;
      script.async = true;
      script.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('CHECKOUT_LOAD_FAILED')));
      script.onerror = () => {
        loading = null;
        reject(new Error('CHECKOUT_LOAD_FAILED'));
      };
      document.head.appendChild(script);
    });
  return loading;
};

// Opens Checkout for a server-created order. Resolves { gatewayPaymentId, gatewaySignature } on success, rejects with
// { reason, gatewayPaymentId? } when the member closes it (after a failed try, its reason). A failed try keeps Checkout
// open, so the member can try another way to pay with the same order.
export const openRazorpay = async (checkout, { color = '#7A1F2B' } = {}) => {
  const Razorpay = await loadRazorpay();
  return new Promise((resolve, reject) => {
    let lastFailure = null;
    const instance = new Razorpay({
      key: checkout.keyId,
      order_id: checkout.orderId,
      amount: checkout.amountPaise,
      currency: checkout.currency,
      name: checkout.name,
      description: checkout.description,
      prefill: checkout.prefill,
      notes: checkout.notes,
      theme: { color },
      handler: (answer) => resolve({ gatewayPaymentId: answer.razorpay_payment_id, gatewaySignature: answer.razorpay_signature }),
      modal: { ondismiss: () => reject(lastFailure || { reason: 'DISMISSED' }), confirm_close: true },
    });
    instance.on('payment.failed', (answer) => {
      lastFailure = { reason: answer?.error?.description || 'FAILED', gatewayPaymentId: answer?.error?.metadata?.payment_id };
    });
    instance.open();
  });
};
