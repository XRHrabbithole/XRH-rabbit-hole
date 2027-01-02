/* Public client config. Secrets never belong in this file.
   Fill workerUrl after BoOnE deploys the Cloudflare Worker.
   Apple and Google stay off until the Worker reports they are configured.
   xrpUsdRate is a testnet placeholder. Production must fetch a live XRP/USD
   rate in the Worker and re-check the bundle amount when the payment is created. */
window.DOWNBURROW_CONFIG = {
  workerUrl: "",
  siteOrigin: "",
  xrplNetwork: "testnet",
  shop: {
    destination: "rTESTNETPLACEHOLDERDESTINATIONXXXXXX",
    currency: "XRP",
    bundleDiscountUsd: 1,
    xrpUsdRate: 2.5,
    pricesDrops: {
      pickaxe: "1000000",
      drill: "1500000",
      dynamite: "2000000",
      life: "500000"
    }
  }
};
