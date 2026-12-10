import crypto from 'node:crypto';

export const PAYMENT_PROVIDER = 'midtrans';
export const PAYMENT_AMOUNT_IDR = Number(process.env.PAYMENT_AMOUNT_IDR || 29000);

function midtransBaseUrl(isProduction) {
  return isProduction ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com';
}

export async function createMidtransTransaction({ user, orderId, amountIdr, finishUrl, serverKey, isProduction = false }) {
  if (!serverKey) throw new Error('MIDTRANS_SERVER_KEY belum dikonfigurasi.');

  const response = await fetch(`${midtransBaseUrl(isProduction)}/snap/v1/transactions`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      transaction_details: {
        order_id: orderId,
        gross_amount: amountIdr,
      },
      customer_details: {
        email: user.email,
        first_name: user.display_name || user.displayName || 'Pengguna',
      },
      callbacks: finishUrl ? { finish: finishUrl } : undefined,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.redirect_url) {
    const message = data.error_messages?.join(' ') || data.message || `Midtrans mengembalikan status ${response.status}.`;
    throw new Error(message);
  }

  return { token: data.token ?? null, redirectUrl: data.redirect_url, raw: data };
}

export function verifyMidtransSignature(payload, serverKey) {
  if (!payload?.order_id || !payload?.status_code || !payload?.gross_amount || !payload?.signature_key || !serverKey) {
    return false;
  }
  const expected = crypto
    .createHash('sha512')
    .update(`${payload.order_id}${payload.status_code}${payload.gross_amount}${serverKey}`)
    .digest('hex');
  const actual = String(payload.signature_key).toLowerCase();
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(actual);
  return expectedBuffer.length === actualBuffer.length && crypto.timingSafeEqual(expectedBuffer, actualBuffer);
}

export function mapMidtransStatus(payload) {
  const status = String(payload.transaction_status ?? '').toLowerCase();
  if (status === 'settlement') return 'paid';
  if (status === 'capture') {
    const fraudStatus = String(payload.fraud_status ?? '').toLowerCase();
    if (fraudStatus === 'deny') return 'failed';
    if (fraudStatus === 'challenge') return 'pending';
    return 'paid';
  }
  if (status === 'pending') return 'pending';
  if (status === 'expire') return 'expired';
  if (status === 'refund' || status === 'partial_refund') return 'refunded';
  if (['deny', 'cancel', 'failure'].includes(status)) return 'failed';
  return 'pending';
}
