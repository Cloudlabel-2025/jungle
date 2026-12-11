"use client";
import { useState } from "react";
function ResultsTable({ children, label }) {
  return (
    <div
      className="quest-table-scroll"
      tabIndex={0}
      role="region"
      aria-label={label}
    >
      <table>{children}</table>
    </div>
  );
}

export default function QuestionQuestResults({ data, user, busy, command }) {
  const results = data.results;
  const [reason, setReason] = useState(""),
    [acceptPinnedRoster, setAccept] = useState(false),
    [affected, setAffected] = useState([]);
  if (!results) return null;
  const cc = user.role === "CENTRE_COMMAND",
    weekly = results.weekly;
  const final = results.finalizations.at(-1);
  const label = (ids, rows) =>
    ids.map((id) => rows.find((r) => r.id === id)?.name || id).join(", ") ||
    "No eligible winner";
  return (
    <section
      aria-label="Question Quest results"
      className="panel quest-results"
    >
      <h3>Question of the Day</h3>
      {results.wall.length ? (
        results.wall.map((q) => (
          <article key={q.dayKey}>
            <h4>
              {q.dayKey} · {q.author.name} · {q.group.name} · {q.points} Quest
              points
            </h4>
            <p style={{ whiteSpace: "pre-wrap" }}>{q.text}</p>
          </article>
        ))
      ) : (
        <p>No question has been selected for this week.</p>
      )}
      <h3>
        {data.week === 1
          ? "Temporary group standings"
          : "Formal team standings"}
      </h3>
      <p role="status">
        {results.status === "UNDER_REVIEW"
          ? "Results under review. The previous finalized decision is retained below."
          : results.status === "FINALIZED"
            ? `CC-finalized results · revision ${final?.revision || "—"}`
            : "Provisional standings · CC finalization pending"}
      </p>
      {weekly && (
        <>
          <ResultsTable label="Weekly group standings">
            <caption>Weekly points and genuine participation</caption>
            <thead>
              <tr>
                <th>Group/team</th>
                <th>Points</th>
                <th>Participation</th>
                <th>Recognition</th>
              </tr>
            </thead>
            <tbody>
              {weekly.teams.map((t) => (
                <tr key={t.id}>
                  <th>{t.name}</th>
                  <td>
                    {t.points}/{t.maximum}
                  </td>
                  <td>
                    {t.genuine}/{t.size}
                  </td>
                  <td>
                    {t.category === "SMALL_CREW"
                      ? `Small-Crew · ${((t.points / t.maximum) * 100).toFixed(2)}%`
                      : t.category === "STANDARD"
                        ? "Five-player category"
                        : "Separate exception review"}
                    {!t.eligible ? " · eligibility pending" : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </ResultsTable>
          <p>
            Five-player {data.week === 1 ? "temporary-group" : "team"}{" "}
            {data.state === "FINALIZED" ? "winner(s)" : "leader(s)"}:{" "}
            {label(weekly.winners.standard, weekly.teams)}
          </p>
          <p>
            Small-Crew{" "}
            {data.state === "FINALIZED"
              ? "recognition"
              : "provisional leader(s)"}
            : {label(weekly.winners.smallCrew, weekly.teams)}. Exact percentages
            decide ties; unused slots remain in the denominator. Recognition
            adds no points or rewards.
          </p>
          <ResultsTable label="Weekly individual standings">
            <caption>Individual weekly standings</caption>
            <thead>
              <tr>
                <th>Player</th>
                <th>Quest points</th>
              </tr>
            </thead>
            <tbody>
              {weekly.individuals.map((p) => (
                <tr key={p.id}>
                  <th>{p.name}</th>
                  <td>{p.points}</td>
                </tr>
              ))}
            </tbody>
          </ResultsTable>
        </>
      )}
      <h3>Six-week individual and Week 2–6 formal-team totals</h3>
      <p>
        {results.cumulative.complete
          ? "All six weeks finalized. Confirmed championship results."
          : "Running totals; championship results remain provisional until all six weeks are finalized."}{" "}
        Week 1 temporary-group points never transfer to formal teams.
      </p>
      {results.cumulative.underReview.length > 0 && (
        <p>
          Weeks under review: {results.cumulative.underReview.join(", ")}. Last
          confirmed totals are retained separately from the live corrected
          totals.
        </p>
      )}
      <ResultsTable label="Cumulative individual standings">
        <caption>Running individual totals</caption>
        <thead>
          <tr>
            <th>Player</th>
            <th>Live points</th>
            <th>Last confirmed points</th>
          </tr>
        </thead>
        <tbody>
          {results.cumulative.live.individuals.map((p) => (
            <tr key={p.id}>
              <th>{p.name}</th>
              <td>{p.points}</td>
              <td>
                {results.cumulative.confirmed.individuals.find(
                  (x) => x.id === p.id,
                )?.points || 0}
              </td>
            </tr>
          ))}
        </tbody>
      </ResultsTable>
      <ResultsTable label="Cumulative formal-team standings">
        <caption>Running formal-team totals (Week 2 onward)</caption>
        <thead>
          <tr>
            <th>Team</th>
            <th>Live points</th>
            <th>Last confirmed points</th>
          </tr>
        </thead>
        <tbody>
          {results.cumulative.live.formalTeams.map((t) => (
            <tr key={t.id}>
              <th>{t.name}</th>
              <td>{t.points}</td>
              <td>
                {results.cumulative.confirmed.formalTeams.find(
                  (x) => x.id === t.id,
                )?.points || 0}
              </td>
            </tr>
          ))}
        </tbody>
      </ResultsTable>
      {results.cumulative.complete && (
        <p>
          Individual champion(s):{" "}
          {label(
            results.cumulative.confirmed.leaders.individuals,
            results.cumulative.confirmed.individuals,
          )}
          . Five-player formal-team champion(s):{" "}
          {label(
            results.cumulative.confirmed.leaders.standard,
            results.cumulative.confirmed.formalTeams,
          )}
          .
        </p>
      )}
      {results.cumulative.history?.length > 0 && (
        <section aria-label="Championship publication history">
          <h3>Championship publication history</h3>
          {results.cumulative.history.map((h) => (
            <article key={h.revision}>
              <h4>Championship revision {h.revision}</h4>
              <p>
                Individual champion(s):{" "}
                {label(
                  h.standings.leaders.individuals,
                  h.standings.individuals,
                )}{" "}
                · Five-player formal-team champion(s):{" "}
                {label(h.standings.leaders.standard, h.standings.formalTeams)}
              </p>
            </article>
          ))}
        </section>
      )}
      {results.finalizations.length > 0 && (
        <section aria-label="Published result history">
          <h3>Published result history</h3>
          {results.finalizations.map((d) => (
            <article key={d.revision}>
              <h4>
                Revision {d.revision} ·{" "}
                {new Date(d.at).toLocaleString("en-IN", {
                  timeZone: data.timeZone || "Asia/Kolkata",
                })}
              </h4>
              <p>
                Five-player winners:{" "}
                {label(d.result.winners.standard, d.result.teams)} · Small-Crew
                recognition: {label(d.result.winners.smallCrew, d.result.teams)}
              </p>
            </article>
          ))}
        </section>
      )}
      {cc && (
        <section aria-label="CC result decisions">
          <label>
            Decision reason
            <textarea
              value={reason}
              minLength={10}
              maxLength={4000}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          {["CLOSED", "UNDER_REVIEW"].includes(data.state) && (
            <>
              {results.membership?.unavailable && (
                <p role="alert">{results.membership.unavailable}</p>
              )}
              {results.membership?.pinned && (
                <section aria-label="Roster comparison">
                  <h4>Saved award roster and current source</h4>
                  {results.membership.pinned.map((g) => (
                    <p key={g.id}>
                      <strong>{g.id}</strong>
                      <br />
                      Saved: {g.members.join(", ")}
                      <br />
                      Current:{" "}
                      {results.membership.current
                        .find((x) => x.id === g.id)
                        ?.members.join(", ") || "Group no longer present"}
                    </p>
                  ))}
                  <p>
                    {results.membership.changed
                      ? "Membership changed. The original award roster and denominators will be retained only with explicit review."
                      : "Current membership matches the saved award roster."}
                  </p>
                </section>
              )}
              <p>
                {weekly?.pending || 0} competition entries awaiting judgement.
                Review current awards and membership before publishing.
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={acceptPinnedRoster}
                  onChange={(e) => setAccept(e.target.checked)}
                />
                I reviewed membership changes and retain this week's pinned
                roster and award denominators.
              </label>
              <button
                className="btn"
                disabled={busy || reason.trim().length < 10}
                onClick={() =>
                  command("review-results", { reason, acceptPinnedRoster })
                }
              >
                Review awards and roster
              </button>
              <button
                className="btn"
                disabled={busy || !results.review || reason.trim().length < 10}
                onClick={() => command("finalize", { reason })}
              >
                Publish finalized results
              </button>
            </>
          )}
          {data.state === "FINALIZED" && (
            <>
              <p>
                Select the affected existing competition entries below.
                Reopening results does not reopen submissions, reset slots or
                change deadlines.
              </p>
              {data.questions
                .filter((q) => q.entryKind === "COMPETITION")
                .map((q) => (
                  <label key={q.id}>
                    <input
                      type="checkbox"
                      checked={affected.includes(q.id)}
                      onChange={(e) =>
                        setAffected((old) =>
                          e.target.checked
                            ? [...old, q.id]
                            : old.filter((id) => id !== q.id),
                        )
                      }
                    />
                    {q.gamerId} · slot {q.slot} · {q.text.slice(0, 100)}
                  </label>
                ))}
              <button
                className="btn"
                disabled={busy || !affected.length || reason.trim().length < 10}
                onClick={() =>
                  command("reopen-results", { reason, questionIds: affected })
                }
              >
                Reopen named results for correction
              </button>
            </>
          )}
        </section>
      )}
    </section>
  );
}
