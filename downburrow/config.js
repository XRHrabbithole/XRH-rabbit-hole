/* Public client config. Secrets never belong in this file.
   Fill workerUrl after BoOnE deploys the Cloudflare Worker.
   Apple and Google stay off until the Worker reports they are configured. */
window.DOWNBURROW_CONFIG = {
  workerUrl: "",
  siteOrigin: "",
  xrplNetwork: "testnet",
  shop: {
    destination: "rTESTNETPLACEHOLDERDESTINATIONXXXXXX",
    currency: "XRP",
    pricesDrops: {
      pickaxe: "1000000",
      drill: "1500000",
      dynamite: "2000000",
      life: "500000"
    }
  }
};
