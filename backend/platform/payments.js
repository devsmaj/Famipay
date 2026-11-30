'use strict';
const { ApiError } = require("./supabase");
const { createMonerailsMoovAdapter } = require("./monerails-moov");

// Live application registry stays disabled until production approval and a
// separately reviewed order/wallet settlement rollout.
class DisabledMobileMoney {
  constructor(provider) {
    this.provider = provider;
    this.enabled = false;
  }
  async initiate() {
    throw new ApiError(503, "Mobile money is not activated.");
  }
  async verifyWebhook() {
    throw new ApiError(503, "Verified provider webhooks are not configured.");
  }
  async payout() {
    throw new ApiError(503, "Mobile money payouts are not activated.");
  }
  async refund() {
    throw new ApiError(503, "Provider refunds are not activated.");
  }
}

function createProviders({ env = process.env, request = fetch, now } = {}) {
  return Object.freeze({
    airtel_money: new DisabledMobileMoney("airtel_money"),
    moov_money: createMonerailsMoovAdapter({ env, request, ...(now ? { now } : {}) }),
  });
}

module.exports = {
  providers: Object.freeze({
    airtel_money: new DisabledMobileMoney("airtel_money"),
    moov_money: new DisabledMobileMoney("moov_money"),
  }),
  createProviders,
};
