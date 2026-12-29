// Optional live configuration. Leave enabled=false for static-only projects.
// Deploy the matching Cloudflare Worker first, then replace the example URLs.
// This file is public: NEVER place tokens, credentials or private keys here.
export const liveConfig = {
  enabled: false,
  game: "demo",
  wsBaseUrl: "wss://live.example.com",
  httpBaseUrl: "https://live.example.com",
};
