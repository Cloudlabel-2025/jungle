"use client";
import { FolderCode, BookOpen, FlaskConical } from "lucide-react";
export default function FoundationBrief({ investigation, onFile }) {
  if (!investigation) return null;
  return (
    <section
      className="foundation-investigation-brief"
      aria-label="Mission brief"
    >
      <p>{investigation.symptom}</p>
      <p className="foundation-investigation-flow">{investigation.flow}</p>
      <h4>Files to analyse</h4>
      <div className="foundation-investigation-files">
        {investigation.files.map((file) => {
          const Icon =
            file.role === "repair"
              ? FolderCode
              : file.role === "verify"
                ? FlaskConical
                : BookOpen;
          return (
            <button
              type="button"
              className="lab-tool"
              key={file.path}
              onClick={() => onFile(file.path)}
            >
              <Icon size={17} />
              <span>
                <strong>
                  {file.role === "repair"
                    ? "Repair here"
                    : file.role === "verify"
                      ? "Verify with"
                      : "Read for context"}
                </strong>
                <code>{file.path}</code>
                <small>{file.purpose}</small>
              </span>
            </button>
          );
        })}
      </div>
      <p className="muted">
        Read how these files connect. The faulty lines are not marked; your job
        is to locate and explain the problem.
      </p>
    </section>
  );
}
