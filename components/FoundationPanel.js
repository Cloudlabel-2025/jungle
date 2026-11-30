"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export default function FoundationPanel({ title, onClose, children }) {
  const dialog = useRef(null),
    close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const target = dialog.current;
    const previous = document.activeElement;
    target.showModal();
    return () => {
      target.close();
      previous?.focus?.();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="foundation-panel"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        close.current();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close.current();
      }}
    >
      <div className="foundation-panel-surface">
        <header>
          <h3>{title}</h3>
          <button
            type="button"
            className="lab-tool"
            aria-label={`Close ${title}`}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </header>
        <div className="foundation-panel-body">{children}</div>
      </div>
    </dialog>
  );
}
