export function isStripeTestSecret(secret) {
  return typeof secret === "string" && secret.startsWith("sk_test_") && secret.length > 8;
}

export function getStripeTestSecret(secret = process.env.STRIPE_SECRET_KEY) {
  return isStripeTestSecret(secret) ? secret : null;
}
