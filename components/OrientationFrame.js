"use client";
import { usePathname } from "next/navigation";
export default function OrientationFrame({ children }) {
  const path = usePathname() || "";
  const mobile =
    /\/(?:question-quest|messages|week-one-ask-mc|team-room)\/?$/.test(path) ||
    /\/discussion\/dashboard\/?$/.test(path);
  return (
    <div
      className={`orientation-frame ${mobile ? "mobile-discussion-view" : ""} ${/\/question-quest\/?$/.test(path) ? "focused-quest-view" : ""}`}
    >
      <section
        className="landscape-required"
        aria-label="Landscape orientation required"
      >
        <span className="landscape-phone" aria-hidden="true">
          ↻
        </span>
        <h2>Turn your phone to play</h2>
        <p>
          VOW is played in landscape. Rotate your phone to continue your
          journey.
        </p>
      </section>
      <div className="landscape-app-content">{children}</div>
    </div>
  );
}
