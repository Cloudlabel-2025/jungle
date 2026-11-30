"use client";
import MissionStars from "./MissionStars";
export default function AcademyStars({ stars = 0, pendingValidation = false }) {
  return (
    <span className="academy-stars">
      <MissionStars stars={stars || 0} />
      <small>
        {pendingValidation || stars === null
          ? "Awaiting star validation"
          : stars
            ? `${stars}/3 earned stars`
            : "Earn up to 3 stars"}
      </small>
    </span>
  );
}
