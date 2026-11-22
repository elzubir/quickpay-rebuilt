export type StripeConnectSetupStatus = {
  ready: boolean;
  testModeOnly: boolean;
  missingRequirements: string[];
  webhookEndpoints: {
    connectedAccounts: string;
    accountStatusEvents: string;
  } | null;
};

export function getStripeConnectSetupStatus(
  env?: Record<string, string | undefined>
): StripeConnectSetupStatus;
