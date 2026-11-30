export default function ExpeditionTrail({ width }) {
  return (
    <div className="expedition-trail" aria-hidden="true">
      {Array.from({ length: Math.ceil(width / 1900) }, (_, index) => (
        <div
          key={index}
          className="expedition-region"
          style={{
            left: index * 1900,
            backgroundImage: `url(/images/uncharted-${["west", "valley", "east"][index % 3]}.webp)`,
          }}
        />
      ))}
    </div>
  );
}
