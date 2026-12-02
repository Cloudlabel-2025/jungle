import postcss from 'postcss';
import {readRepairHTML, htmlAttributes, htmlText, visibleRepairElement} from './academy-html.js';

export function htmlChecks(task, source) {
  const { nodes, errors } = readRepairHTML(source),
    visible = nodes.filter(visibleRepairElement),
    attrs = htmlAttributes;
  if (errors.length)
    return [
      {
        field: "HTML syntax",
        ok: false,
        expected: "Valid markup without duplicate attributes",
      },
    ];
  const find = (tag) => visible.filter((n) => n.tagName === tag);
  const safe = nodes.every(
    (n) =>
      n.tagName !== "script" &&
      (n.attrs || []).every(
        (a) => !a.name.startsWith("on") && !/^javascript:/i.test(a.value),
      ),
  );
  if (task.id === "semantic-camp") {
    const input = find("input").find(
      (n) => attrs(n).id === "crew-name" && attrs(n).name === "crewName",
    );
    return [
      {
        field: "Main heading",
        ok:
          find("main").some((n) => htmlText(n).includes("Camp desk")) &&
          find("h1").some((n) => htmlText(n) === "Camp desk"),
        expected: "A visible Camp desk heading in the main screen",
      },
      {
        field: "Crew name field",
        ok:
          !!input &&
          !Object.hasOwn(attrs(input), "disabled") &&
          Object.hasOwn(attrs(input), "required") &&
          find("label").some(
            (n) => attrs(n).for === "crew-name" && htmlText(n) === "Crew name",
          ),
        expected:
          'The enabled input must have id="crew-name", name="crewName" and required, with its Crew name label linked to that identifier. The id and name have different jobs.',
        found: `Input field name: ${JSON.stringify(htmlAttributes(find('input').find(n=>htmlAttributes(n).id==='crew-name') || {}).name ?? '(missing)')}; expected "crewName". Also check the label link and required state.`,
      },
      {
        field: "Live status",
        ok: find("output").some(
          (n) => attrs(n)["aria-live"] === "polite" && htmlText(n) === "Ready",
        ),
        expected: "A visible Ready output with polite live announcements",
      },
      {
        field: "Screen safety",
        ok: safe,
        expected:
          "Keep this markup free of added scripts and inline event handlers",
      },
    ];
  }
  const has = (n, c) => (attrs(n).class || "").split(/\s+/).includes(c);
  const ancestor = (n, c) => {
    for (let p = n.parentNode; p; p = p.parentNode) if (has(p, c)) return true;
    return false;
  };
  const cards = visible.filter(
    (n) =>
      has(n, "card-body") &&
      ancestor(n, "card") &&
      ancestor(n, "col-12") &&
      ancestor(n, "col-md-6") &&
      ancestor(n, "row") &&
      ancestor(n, "container"),
  );
  return [
    {
      field: "Bootstrap stylesheet",
      ok: find("link").some(
        (n) =>
          attrs(n).rel === "stylesheet" && attrs(n).href === "/bootstrap.css",
      ),
      expected: "Load the supplied local Bootstrap stylesheet",
    },
    {
      field: "Responsive supply cards",
      ok: ["Tent", "Water"].every((title) =>
        cards.some((n) => htmlText(n) === title),
      ),
      expected:
        "Tent and Water in separate Bootstrap cards, full width on small screens and half width from md",
    },
    {
      field: "Screen safety",
      ok: safe,
      expected:
        "Keep this markup free of added scripts and inline event handlers",
    },
  ];
}
export function cssChecks(source) {
  const root = postcss.parse(source),
    styles = {};
  root.walkRules((rule) => {
    if (rule.parent.type !== "root") return;
    for (const selector of rule.selector.split(",").map((s) => s.trim())) {
      const out = (styles[selector] ||= {});
      rule.walkDecls((d) => {
        if (!out[d.prop]?.important || d.important)
          out[d.prop] = {
            value: d.value.replace(/\s+/g, ""),
            important: d.important,
          };
      });
    }
  });
  const camp = styles[".camp"] || {},
    focus = styles["button:focus-visible"] || {},
    value = (k) => camp[k]?.value;
  return [
    {
      field: "Grid layout",
      ok: value("display") === "grid",
      expected: "The camp uses CSS grid",
    },
    {
      field: "Readable spacing",
      ok: ["1rem", "16px"].includes(value("gap")),
      expected: "A one-rem (16px) gap between grid items",
    },
    {
      field: "Responsive columns",
      ok: /^repeat\(auto-(fit|fill),minmax\(220px,1fr\)\)$/.test(
        value("grid-template-columns") || "",
      ),
      expected:
        "Responsive columns with a 220px minimum and equal remaining width",
    },
    {
      field: "Keyboard focus",
      ok: !!focus.outline && /^(?:3pxsolid|solid3px)/.test(focus.outline.value),
      expected:
        "A visible three-pixel solid outline on keyboard-focused buttons",
    },
  ];
}
