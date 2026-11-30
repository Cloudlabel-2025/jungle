"use client";
export function codeCheckErrors(checks = []) {
  return checks
    .filter((check) => !check.passed)
    .flatMap((check) =>
      check.errors?.length
        ? check.errors
        : [
            {
              file:
                check.target?.file ||
                {
                  "Frontend structure & accessible controls":
                    "public/index.html",
                  "Responsive layout & keyboard focus": "public/styles.css",
                  "Browser events, validation & rendering": "public/app.js",
                  "Express API & server validation": "server/app.js",
                  "Schema, connection & owner-scoped persistence":
                    "server/model.js",
                  "Practice fixtures & test integrity":
                    "test/contracts.test.js",
                }[check.label] ||
                "camp.html",
              field: check.target?.field || check.label,
              message:
                check.message ||
                "This requirement has not passed. Check the task specification, correct your code and run checks again.",
              details: check.details,
            },
          ],
    );
}
export default function CodeFieldErrors({ checks, file, id, onSelectFile }) {
  const errors = codeCheckErrors(checks);
  const local = errors.filter((error) => error.file === file);
  const other = [
    ...new Set(
      errors.filter((error) => error.file !== file).map((error) => error.file),
    ),
  ];
  if (!errors.length) return null;
  return (
    <div
      id={id}
      className="code-field-errors"
      role="status"
      aria-label={
        local.length ? `Errors in ${file}` : "Other files needing attention"
      }
    >
      {local.length > 0 && (
        <ul>
          {local.map((error, index) => (
            <li key={`${error.field}-${index}`}>
              <strong>{error.field}</strong>
              {error.details ? (
                <>
                  <dl>
                    <dt>Found</dt>
                    <dd>{error.details.found}</dd>
                    <dt>Expected</dt>
                    <dd>{error.details.expected}</dd>
                    <dt>How to fix</dt>
                    <dd>{error.details.fix}</dd>
                  </dl>
                  <details>
                    <summary>Why this matters</summary>
                    <p>{error.details.why}</p>
                  </details>
                </>
              ) : (
                <span>{error.message}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {onSelectFile && other.length > 0 && (
        <div className="code-error-files">
          <span>Other files needing attention:</span>
          {other.map((path) => (
            <button type="button" key={path} onClick={() => onSelectFile(path)}>
              {path}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
