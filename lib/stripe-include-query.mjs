/**
 * Stripe API v2 expects repeated array values as explicitly indexed query keys
 * (for example include[0], include[1]); the unindexed [] form is rejected.
 */
export function appendIndexedQueryParams(searchParams, key, values) {
  values.forEach((value, index) => {
    searchParams.append(`${key}[${index}]`, value);
  });
  return searchParams;
}
