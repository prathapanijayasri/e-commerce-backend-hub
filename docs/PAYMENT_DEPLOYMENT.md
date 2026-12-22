# Payment Deployment

## Environment Variables (Backend)

```env
RAZORPAY_ENABLED=false
RAZORPAY_MODE=test
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
PAYMENT_RESERVATION_TTL_MINUTES=15
```

- Leave `RAZORPAY_ENABLED=false` in production until the project owner explicitly approves Test Mode credentials.
- Never configure `RAZORPAY_MODE=live` or `rzp_live_*` keys.
- Never expose `RAZORPAY_KEY_SECRET` or `RAZORPAY_WEBHOOK_SECRET` in frontend `VITE_*` variables.
- Ensure Vercel/Render builds continue serving Demo Checkout when Razorpay Test Mode is disabled.
- Razorpay Checkout JS (`checkout.razorpay.com/v1/checkout.js`) is lazy-loaded only when the customer initiates a Test Mode payment.
