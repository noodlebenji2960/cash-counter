import { ConsentBanner } from "./ConsentBanner";
import "./Notices.css";
import { UpdatePrompt } from "./UpdatePrompt";

/** Messages that float over the bottom of any screen, stacked when there are several. */
export function Notices() {
  return (
    <div className="notices">
      <ConsentBanner />
      <UpdatePrompt />
    </div>
  );
}
