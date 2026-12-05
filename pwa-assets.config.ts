import { defineConfig, minimal2023Preset } from "@vite-pwa/assets-generator/config";

// Every icon size is made from public/icon.svg when the app is built. The icon is already
// a full square of the accent colour with room around its drawing, so nothing is shrunk
// onto white, which is what the generator would otherwise do for phones.
const fullBleed = { padding: 0, resizeOptions: { background: "#008a00" } };

export default defineConfig({
  headLinkOptions: { preset: "2023" },
  preset: {
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
    maskable: { ...minimal2023Preset.maskable, ...fullBleed },
    apple: { ...minimal2023Preset.apple, ...fullBleed },
  },
  images: ["public/icon.svg"],
});
