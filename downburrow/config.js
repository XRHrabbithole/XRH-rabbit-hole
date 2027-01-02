/* Public client config. Secrets never belong in this file.
   Fill workerUrl after BoOnE deploys the Cloudflare Worker.
   Apple and Google stay off until the Worker reports they are configured.
   xrpUsdRate is a testnet placeholder. Production must fetch a live XRP/USD
   rate in the Worker and re-check the bundle amount when the payment is created. */
window.DOWNBURROW_CONFIG = {
  workerUrl: "",
  siteOrigin: "",
  xrplNetwork: "testnet",
  music: {
    login: "assets/login-music-magical-storytime.mp3",
    loginGain: 0.42,
    intro: {
      videoWebm: "assets/intro/downburrow-intro-final-silent.webm",
      videoMp4: "assets/intro/downburrow-intro-final.mp4",
      audioOgg: "assets/intro/downburrow-intro-audio.ogg",
      audioM4a: "assets/intro/downburrow-intro-audio.m4a",
      poster: "assets/intro/downburrow-intro-poster-1280x720.jpg"
    },
    level: "assets/sfx-ambience.mp3",
    levels: {}
  },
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
