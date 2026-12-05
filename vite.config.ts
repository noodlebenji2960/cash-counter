/// <reference types="vitest/config" />
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin, type UserConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// GitHub Pages serves the app under /<repo>/. The deploy workflow passes that path in
// BASE_PATH (taken from the Pages settings, so a rename or a custom domain needs no change
// here); everywhere else the app lives at the root.
const base = process.env.BASE_PATH ?? "/";

const { version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
) as { version: string };

/** The commit this build was made from: shown in Settings to tell installed copies apart. */
function commit(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "dev";
  }
}

/** The project's page, from GitHub Actions or the git remote: nothing here names the repo. */
function repositoryUrl(): string {
  if (process.env.GITHUB_REPOSITORY) {
    return `${process.env.GITHUB_SERVER_URL ?? "https://github.com"}/${process.env.GITHUB_REPOSITORY}`;
  }
  try {
    const remote = execSync("git remote get-url origin", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
    // git@github.com:user/repo.git and https://github.com/user/repo.git → https://github.com/user/repo
    const match = /^(?:git@|https:\/\/)([^:/]+)[:/](.+?)(?:\.git)?$/.exec(remote);
    return match ? `https://${match[1]}/${match[2]}` : "";
  } catch {
    return "";
  }
}

/**
 * Writes version.json next to the app. The deploy workflow reads it from the live site to
 * confirm that the build it just published is the one being served.
 */
function versionFile(): Plugin {
  return {
    name: "version-file",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "version.json",
        source: `${JSON.stringify({ version, commit: commit() })}\n`,
      });
    },
  };
}

/**
 * Content Security Policy for the built page: scripts and styles only from the app itself,
 * plus Google's tag and the hosts it reports to (used only after consent). GitHub Pages
 * cannot send headers, so the policy travels in the page. The dev server is left alone:
 * it relies on inline scripts.
 */
function contentSecurityPolicy(): Plugin {
  const google = "https://*.googletagmanager.com https://*.google-analytics.com";
  const policy = [
    "default-src 'self'",
    `script-src 'self' ${google}`,
    // React sets positions with style attributes (the chart's tooltip).
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: ${google}`,
    `connect-src 'self' ${google} https://*.analytics.google.com`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join("; ");
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content: policy },
        injectTo: "head-prepend",
      },
    ],
  };
}

/**
 * Who the footer credits: the owner of the repository, under the name their GitHub profile
 * shows (so it follows the profile), linking to that profile. Without a GitHub repository
 * there is no credit; without an answer from GitHub the account name is used.
 */
async function author(repository: string): Promise<{ name: string; url: string }> {
  const login = /^https:\/\/github\.com\/([^/]+)\//.exec(`${repository}/`)?.[1];
  if (!login) return { name: "", url: "" };
  const url = `https://github.com/${login}`;
  // Tests must not depend on the network.
  if (process.env.VITEST) return { name: login, url };
  try {
    const token = process.env.GITHUB_TOKEN;
    const response = await fetch(`https://api.github.com/users/${login}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
      signal: AbortSignal.timeout(5000),
    });
    const profile = (await response.json()) as { name?: string | null };
    return { name: (response.ok && profile.name) || login, url };
  } catch {
    return { name: login, url };
  }
}

// https://vite.dev/config/
export default defineConfig(async (): Promise<UserConfig> => {
  // VITE_ variables reach the app as import.meta.env. The version is shown in Settings
  // ("1.0.0 (abc1234)"); VITE_GA_MEASUREMENT_ID comes from the environment (see README).
  const repository = repositoryUrl();
  const credit = await author(repository);
  process.env.VITE_APP_VERSION = `${version} (${commit()})`;
  process.env.VITE_REPOSITORY_URL = repository;
  process.env.VITE_AUTHOR_NAME = credit.name;
  process.env.VITE_AUTHOR_URL = credit.url;

  return {
    base,
    plugins: [
      react(),
      versionFile(),
      contentSecurityPolicy(),
      VitePWA({
        // Tell the user a new version is ready instead of reloading under their fingers.
        registerType: "prompt",
        // Every icon size is generated from public/icon.svg at build time (pwa-assets.config.ts).
        pwaAssets: { config: true, overrideManifestIcons: true, injectThemeColor: false },
        manifest: {
          name: "Cash Counter",
          short_name: "Cash Counter",
          description:
            "Count tills and safes by denomination and split each till into float and banking.",
          display: "standalone",
          // The accent colour: the app opens from a solid tile of it.
          background_color: "#008a00",
          theme_color: "#008a00",
          categories: ["finance", "productivity", "utilities"],
        },
        workbox: {
          // The plugin adds the web manifest itself: listing it here as well gives the cache
          // list two versions of one file, and the service worker then caches nothing.
          globPatterns: ["**/*.{js,css,html,svg,png,ico}"],
          cleanupOutdatedCaches: true,
        },
      }),
    ],
    test: {
      environment: "jsdom",
      setupFiles: ["src/test/setup.ts"],
      include: ["src/**/*.test.{ts,tsx}"],
      coverage: {
        provider: "v8",
        include: ["src/**/*.{ts,tsx}"],
        exclude: ["src/**/*.test.{ts,tsx}", "src/test/**", "src/**/*.d.ts", "src/main.tsx"],
        reporter: ["text", "html"],
        // The money logic must stay fully tested; the rest may not slip far.
        thresholds: {
          lines: 85,
          functions: 85,
          branches: 75,
          "src/domain/**": { lines: 100, functions: 100, branches: 90 },
        },
      },
    },
  };
});
