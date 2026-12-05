import { ConsentBanner } from "./ConsentBanner";
import { InstallPrompt } from "./InstallPrompt";
import "./Notices.css";
import { StorageWarning } from "./StorageWarning";
import { UpdatePrompt } from "./UpdatePrompt";

/** Messages that float over the bottom of any screen, stacked when there are several. */
export function Notices() {
  return (
    <div className="notices">
      <StorageWarning />
      <ConsentBanner />
      <InstallPrompt />
      <UpdatePrompt />
    </div>
  );
}
