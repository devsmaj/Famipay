'use strict';
const { ApiError } = require("./supabase");
const { createMoovMoneyChadAdapter } = require("./moov-money-chad");

// Production remains fail-closed. Only an explicitly configured cp_test_ sandbox
// client can be constructed; the live application does not register it by default.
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

function createProviders({ env = process.env, request = fetch } = {}) {
  return Object.freeze({
    airtel_money: new DisabledMobileMoney("airtel_money"),
    moov_money: createMoovMoneyChadAdapter({ env, request }),
  });
}

module.exports = {
  providers: Object.freeze({
    airtel_money: new DisabledMobileMoney("airtel_money"),
    moov_money: new DisabledMobileMoney("moov_money"),
  }),
  createProviders,
};
