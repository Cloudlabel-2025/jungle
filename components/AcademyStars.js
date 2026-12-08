import { Star } from "lucide-react";

export default function AcademyStars({
  stars = 0,
  pendingValidation = false,
  value,
}) {
  const rating = value ?? stars ?? 0;
  const icons = (
    <span
      className="academy-star-icons"
      role="img"
      aria-label={`${rating} of 3 stars`}
    >
      {[1, 2, 3].map((star) => (
        <Star
          key={star}
          aria-hidden="true"
          className={star <= rating ? "is-earned" : "is-empty"}
        />
      ))}
    </span>
  );
  if (value !== undefined) return icons;
  return (
    <span className="academy-stars">
      {icons}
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
