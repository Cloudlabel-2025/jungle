// Parse as data only. Browser-equivalent HTML formatting must not change a grade.
import { parse, parseFragment } from "parse5";

const booleanAttributes = new Set([
  "required",
  "disabled",
  "checked",
  "multiple",
  "readonly",
  "hidden",
  "selected",
  "autofocus",
]);
export function readRepairHTML(source) {
  const errors = [];
  const root = (/<!doctype\b|<html\b/i.test(source) ? parse : parseFragment)(
    source,
    { onParseError: (error) => errors.push(error.code) },
  );
  const nodes = [],
    stack = [{ node: root, depth: 0 }];
  while (stack.length) {
    const { node, depth } = stack.pop();
    if (depth > 64 || nodes.length > 4096)
      throw Error("Keep this repair to a small, readable HTML screen.");
    nodes.push(node);
    for (const child of node.childNodes || [])
      stack.push({ node: child, depth: depth + 1 });
  }
  return {
    root,
    nodes,
    errors: errors.filter((code) => code !== "missing-doctype"),
  };
}
export const htmlAttributes = (node) =>
  Object.fromEntries(
    (node.attrs || []).map(({ name, value }) => [name, value]),
  );
export function htmlText(node) {
  const stack = [node],
    parts = [];
  while (stack.length) {
    const current = stack.pop();
    if (current.nodeName === "#text") parts.push(current.value);
    else stack.push(...[...(current.childNodes || [])].reverse());
  }
  return parts.join("").replace(/\s+/g, " ").trim();
}
export function visibleRepairElement(node) {
  for (let current = node; current; current = current.parentNode) {
    const attrs = htmlAttributes(current);
    if (
      Object.hasOwn(attrs, "hidden") ||
      attrs["aria-hidden"]?.toLowerCase() === "true" ||
      /(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:[;\s]|$))/i.test(
        attrs.style || "",
      )
    )
      return false;
  }
  return true;
}
export function canonicalRepairHTML(source) {
  const { root, errors } = readRepairHTML(source);
  if (errors.length) throw Error("Check HTML syntax and duplicate attributes.");
  function nodeValue(node) {
    if (node.nodeName === "#comment") return null;
    if (node.nodeName === "#text")
      return node.value.replace(/\s+/g, " ").trim() || null;
    const attrs = (node.attrs || [])
      .map(({ name, value }) => [
        name,
        booleanAttributes.has(name)
          ? true
          : name === "class"
            ? value.trim().split(/\s+/).sort().join(" ")
            : ["type", "aria-live"].includes(name)
              ? value.toLowerCase()
              : value,
      ])
      .sort((a, b) => a[0].localeCompare(b[0]));
    return [
      node.tagName || node.nodeName,
      attrs,
      (node.childNodes || []).map(nodeValue).filter((value) => value !== null),
    ];
  }
  return JSON.stringify(nodeValue(root));
}
