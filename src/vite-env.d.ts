/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface ImportMetaEnv {
  /** Version and commit of this build, set in vite.config.ts ("1.0.0 (abc1234)"). */
  readonly VITE_APP_VERSION: string;
  /** Google Analytics 4 measurement id ("G-…"). Absent or empty = no analytics in this build. */
  readonly VITE_GA_MEASUREMENT_ID?: string;
  /** The project's page on GitHub, for the privacy notice; empty when it cannot be worked out. */
  readonly VITE_REPOSITORY_URL: string;
  /** Who is credited in the footer, and their profile: the owner of the repository. */
  readonly VITE_AUTHOR_NAME: string;
  readonly VITE_AUTHOR_URL: string;
}
