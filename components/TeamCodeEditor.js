"use client";
import { useEffect, useRef, useState } from "react";
import { EditorView, basicSetup } from "codemirror";
import { EditorState, Compartment, Transaction } from "@codemirror/state";
import { keymap } from "@codemirror/view";
import { indentWithTab } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { css } from "@codemirror/lang-css";
import { json } from "@codemirror/lang-json";
import { html } from "@codemirror/lang-html";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { diffChars } from "diff";
import {
  assessedEditorProtection,
  assessedContentAttributes,
  applicationCodeLoad,
} from "@/lib/assessed-editor.js";
import { inputPolicyMessage } from "@/lib/assessed-input-policy.js";
import {formatCode,codeParser} from '@/lib/code-format.js';

const language = (path) =>
  path.endsWith(".css")
    ? css()
    : path.endsWith(".json")
      ? json()
      : path.endsWith(".html")
        ? html()
        : javascript({ jsx: true });
const syntax = syntaxHighlighting(
  HighlightStyle.define([
    { tag: [tags.keyword, tags.modifier], color: "#569cd6" },
    { tag: tags.comment, color: "#7e996e" },
    { tag: tags.string, color: "#ce9178" },
    { tag: [tags.number, tags.bool, tags.null], color: "#b5cea8" },
    { tag: [tags.variableName, tags.propertyName], color: "#9cdcfe" },
    {
      tag: [tags.function(tags.variableName), tags.function(tags.propertyName)],
      color: "#dcdcaa",
    },
    { tag: [tags.tagName, tags.typeName], color: "#4ec9b0" },
    { tag: tags.attributeName, color: "#9cdcfe" },
    { tag: tags.operator, color: "#d4d4d4" },
  ]),
);
const theme = EditorView.theme(
  {
    "&": {
      height: "100%",
      minHeight: "0",
      minWidth: "0",
      backgroundColor: "#1e1e1e",
      color: "#d4d4d4",
      fontSize: "var(--lab-editor-font-size,14px)",
    },
    ".cm-scroller": {
      fontFamily: '"Roboto Mono",Consolas,monospace',
      fontVariantLigatures: "none",
      fontFeatureSettings: '"liga" 0, "calt" 0',
      lineHeight: "var(--lab-editor-line-height,1.7)",
      overflow: "auto",
      minHeight: "0",
      maxHeight: "100%",
      scrollbarWidth: "thin",
      scrollbarColor: "#68765b transparent",
    },
    ".cm-scroller::-webkit-scrollbar": { width: "6px", height: "6px" },
    ".cm-scroller::-webkit-scrollbar-track": { backgroundColor: "transparent" },
    ".cm-scroller::-webkit-scrollbar-thumb": {
      backgroundColor: "#68765b",
      borderRadius: "6px",
    },
    ".cm-scroller::-webkit-scrollbar-thumb:hover": {
      backgroundColor: "#a6b88c",
    },
    ".cm-scroller::-webkit-scrollbar-corner": { backgroundColor: "transparent" },
    ".cm-content": { padding: "16px 0", caretColor: "var(--exp-lagoon, #8bd7cc)" },
    ".cm-gutters": {
      backgroundColor: "#1e1e1e",
      color: "#858585",
      borderRight: "1px solid #333333",
    },
    ".cm-activeLine,.cm-activeLineGutter": { backgroundColor: "#282828" },
    ".cm-cursor": { borderLeftColor: "#aeafad" },
    ".cm-selectionBackground": { backgroundColor: "#264f78 !important" },
    ".cm-tooltip": {
      backgroundColor: "var(--exp-surface-raised, #343c30)",
      color: "var(--exp-text, #ece9db)",
      border: "1px solid var(--exp-border, #4a5442)",
    },
  },
  { dark: true },
);
export default function TeamCodeEditor({
  path,
  value,
  onChange,
  onSave,
  disabled,
  assessed = false,
  invalid = false,
  describedBy,
  onAssessmentSignal,
}) {
  const host = useRef(),
    view = useRef(),
    current = useRef({ path, value, onChange, onSave, disabled, assessed }),
    configs = useRef({ lang: new Compartment(), edit: new Compartment() }),
    docs = useRef(new Map());
  const [inputNotice, setInputNotice] = useState("");
  const [formatNotice,setFormatNotice]=useState(''),[formatting,setFormatting]=useState(false);
  async function format(){if(disabled||formatting)return;const start={path,value};setFormatting(true);setFormatNotice('');try{const next=await formatCode(path,value);if(current.current.path!==start.path||current.current.value!==start.value){setFormatNotice('Code changed while formatting. Try again.');return;}if(!current.current.disabled)current.current.onChange(next);}catch(error){setFormatNotice(`Cannot format yet: ${error.message}`);}finally{setFormatting(false);}}
  const lastSignal = useRef({});
  current.current = {
    path,
    value,
    onChange,
    onSave,
    disabled,
    assessed,
    onAssessmentSignal,
  };
  function report(kind) {
    const now = Date.now();
    if (now - (lastSignal.current[kind] || 0) < 600) return;
    lastSignal.current[kind] = now;
    if (kind !== "LARGE_EDIT") setInputNotice(inputPolicyMessage(kind));
    if (!current.current.disabled) current.current.onAssessmentSignal?.(kind);
  }
  useEffect(() => {
    const makeState = (p, text, off) =>
      EditorState.create({
        doc: text,
        extensions: [
          basicSetup,
          assessedEditorProtection(() => current.current, report),
          theme,
          syntax,
          keymap.of([
            indentWithTab,
            {
              key: "Mod-s",
              run: () => {
                current.current.onSave?.();
                return true;
              },
            },
          ]),
          configs.current.lang.of(language(p)),
          configs.current.edit.of([
            EditorView.editable.of(!off),
            EditorState.readOnly.of(Boolean(off)),
          ]),
          EditorView.contentAttributes.of(() =>
            assessedContentAttributes(
              current.current.assessed,
              current.current.path,
            ),
          ),
          EditorView.updateListener.of((update) => {
            if (
              update.docChanged &&
              !update.transactions.every((t) =>
                t.annotation(Transaction.remote),
              )
            )
              current.current.onChange(update.state.doc.toString());
          }),
        ],
      });
    const instance = new EditorView({
      state: makeState(path, value, disabled),
      parent: host.current,
    });
    view.current = { instance, path, makeState };
    return () => {
      instance.destroy();
      view.current = null;
    };
  }, []);
  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    const { instance, makeState } = editor;
    if (editor.path !== path) {
      docs.current.set(editor.path, instance.state);
      instance.setState(
        docs.current.get(path) || makeState(path, value, disabled),
      );
      editor.path = path;
    }
    const previous = instance.state.doc.toString();
    if (previous !== value) {
      const parts = diffChars(previous, value, { timeout: 25 }),
        changes = [];
      let offset = 0,
        pending;
      if (parts)
        for (const part of parts) {
          if (!part.added && !part.removed) {
            if (pending) changes.push(pending);
            pending = null;
            offset += part.value.length;
          } else {
            pending ||= { from: offset, to: offset, insert: "" };
            if (part.removed) {
              offset += part.value.length;
              pending.to = offset;
            } else pending.insert += part.value;
          }
        }
      if (pending) changes.push(pending);
      instance.dispatch({
        changes: parts
          ? changes
          : { from: 0, to: previous.length, insert: value },
        annotations: [
          Transaction.remote.of(true),
          applicationCodeLoad.of(true),
        ],
      });
    }
    instance.dispatch({
      effects: [
        configs.current.lang.reconfigure(language(path)),
        configs.current.edit.reconfigure([
          EditorView.editable.of(!disabled),
          EditorState.readOnly.of(Boolean(disabled)),
        ]),
      ],
    });
    instance.contentDOM.setAttribute("aria-label", `${disabled ? "Read" : "Edit"} ${path}`);
    instance.contentDOM.setAttribute("aria-readonly", String(Boolean(disabled)));
    instance.contentDOM.setAttribute("aria-invalid", String(invalid));
    if (describedBy)
      instance.contentDOM.setAttribute("aria-describedby", describedBy);
    else instance.contentDOM.removeAttribute("aria-describedby");
  }, [path, value, disabled, assessed, invalid, describedBy]);
  return (
    <div className="team-code-editor-shell">
      <div className="lab-editor-tools"><span>{path.split('.').at(-1)?.toUpperCase()} · UTF-8 · 2 spaces</span><button type="button" disabled={disabled||formatting||!codeParser(path)} onClick={format}>{formatting?'Formatting…':'Format code'}</button></div>
      {formatNotice&&<p className="lab-format-notice" role="status">{formatNotice}</p>}
      <div className="team-code-editor" ref={host} />
      {assessed && inputNotice && (
        <div className="code-input-notice" role="status" aria-live="polite">
          <span>{inputNotice}</span>
          <button
            type="button"
            aria-label="Dismiss editor notice"
            onClick={() => {
              setInputNotice("");
              view.current?.instance.focus();
            }}
          >
            OK
          </button>
        </div>
      )}
    </div>
  );
}
