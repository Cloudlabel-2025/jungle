// Never import this module into a client component: reference code stays on the server.
import { createHash } from "node:crypto";
import babel from "@babel/standalone";
import {
  readRepairHTML,
  htmlAttributes,
  htmlText,
  visibleRepairElement,
} from "./academy-html.js";

const names = [
  "Lookout",
  "River camp",
  "Forest camp",
  "Mountain camp",
  "Trail camp",
];
export function referencePuzzle(level, slot) {
  const title = names[slot];
  const fields = [
    ["Callsign", "text", "callsign"],
    ["Contact email", "email", "contact"],
    ["Crew size", "number", "crew"],
    ["Departure date", "date", "departure"],
    ["Resource URL", "url", "resource"],
  ];
  const [label, type, key] = fields[slot];
  if (level === 1)
    return {
      language: "html",
      title,
      goal: `Restore the ${title} screen with its heading, labelled ${label.toLowerCase()} input (${type}), join button and live status.`,
      lines: [
        `<section class="camp">`,
        `<h1>${title}</h1>`,
        `<p>Join your expedition crew.</p>`,
        `<label for="${key}-${slot}">${label}</label>`,
        `<input id="${key}-${slot}" type="${type}" required>`,
        `<button type="button">Join ${title}</button>`,
        `<output aria-live="polite">Ready to explore</output>`,
        `</section>`,
      ],
      eligible: [1, 2, 3, 4, 5, 6],
    };
  const variants = [
    {
      name: "supplyCount",
      title: "Supply delivery",
      goal: "Add two supplies to current and return a count that is never below zero.",
      body: [
        "const shipment = 2;",
        "const total = current + shipment;",
        "const lowerBound = 0;",
        "const safeCount = Math.max(lowerBound, total);",
        "return safeCount;",
      ],
      expected: (input) => Math.max(0, input + 2),
    },
    {
      name: "ticketTotal",
      title: "Journey tickets",
      goal: "Tickets cost three coins each. Return the total cost for current tickets, never below zero.",
      body: [
        "const price = 3;",
        "const total = current * price;",
        "const minimum = 0;",
        "const safeTotal = Math.max(minimum, total);",
        "return safeTotal;",
      ],
      expected: (input) => Math.max(0, input * 3),
    },
    {
      name: "remainingPlaces",
      title: "Camp capacity",
      goal: "The camp holds twenty people. Subtract current occupants and return the remaining places, never below zero.",
      body: [
        "const capacity = 20;",
        "const remaining = capacity - current;",
        "const minimum = 0;",
        "const safePlaces = Math.max(minimum, remaining);",
        "return safePlaces;",
      ],
      expected: (input) => Math.max(0, 20 - input),
    },
    {
      name: "boundedScore",
      title: "Trail scoreboard",
      goal: "Keep current score between zero and one hundred, including both boundaries.",
      body: [
        "const maximum = 100;",
        "const minimum = 0;",
        "const nonnegative = Math.max(minimum, current);",
        "const score = Math.min(maximum, nonnegative);",
        "return score;",
      ],
      expected: (input) => Math.min(100, Math.max(0, input)),
    },
    {
      name: "remainingWater",
      title: "Water reserve",
      goal: "Use two litres from current water and return the remaining amount, never below zero.",
      body: [
        "const used = 2;",
        "const remaining = current - used;",
        "const minimum = 0;",
        "const reserve = Math.max(minimum, remaining);",
        "return reserve;",
      ],
      expected: (input) => Math.max(0, input - 2),
    },
  ];
  const variant = variants[slot];
  return {
    language: "javascript",
    title: variant.title,
    goal: `Complete ${variant.name}(current): ${variant.goal}`,
    functionName: variant.name,
    expected: variant.expected,
    lines: [
      `function ${variant.name}(current) {`,
      ...variant.body.map((line) => `  ${line}`),
      "}",
    ],
    eligible: [1, 2, 3, 4, 5],
  };
}
export function chooseGaps(level, slot, seed) {
  const eligible = referencePuzzle(level, slot).eligible,
    pairs = [];
  for (const a of eligible)
    for (const b of eligible) if (b > a + 1) pairs.push([a, b]);
  const digest = createHash("sha256").update(seed).digest();
  return pairs[digest.readUInt32BE(0) % pairs.length];
}
export function publicPuzzle(work) {
  const ref = referencePuzzle(work.level, work.slot);
  return {
    language: ref.language,
    title: ref.title,
    goal: ref.goal,
    lines: ref.lines.map((line, index) =>
      work.gaps.includes(index) ? null : line,
    ),
    gaps: work.gaps,
  };
}
export function investigationSource(work) {
  if (typeof work.repairSource === "string") return work.repairSource;
  const ref = referencePuzzle(work.level, work.slot);
  return ref.lines
    .flatMap((line, index) =>
      work.gaps.includes(index)
        ? work.answers?.[index]?.trim()
          ? [work.answers[index]]
          : []
        : [line],
    )
    .join("\n");
}
export function publicInvestigation(work) {
  const ref = referencePuzzle(work.level, work.slot);
  return {
    mode: "INVESTIGATE",
    language: ref.language,
    title: ref.title,
    goal: ref.goal,
    filename: "camp.html",
    requirements: [
      `Heading: ${ref.title}`,
      "Supporting paragraph: Join your expedition crew.",
      "Keep the labelled input required and use the input type described in the goal. Its label must match its identifier.",
      `Join button: Join ${ref.title}, with type button.`,
      "Status output: Ready to explore, announced with a polite live region.",
    ],
    source: investigationSource(work),
  };
}
export function validateInvestigationSource(source) {
  if (
    typeof source !== "string" ||
    source.length > 16000 ||
    source.includes("\0")
  )
    throw Error("Provide an HTML repair file of at most 16,000 characters.");
  return source;
}
export function checkInvestigation(work, source) {
  try {
    validateInvestigationSource(source);
    const ref = referencePuzzle(1, work.slot),
      { nodes, errors } = readRepairHTML(source);
    const elements = nodes.filter((node) => node.tagName),
      attrs = htmlAttributes;
    const camp = elements.find(
      (node) =>
        node.tagName === "section" &&
        (attrs(node).class || "").split(/\s+/).includes("camp") &&
        visibleRepairElement(node),
    );
    const inside = (node) => {
      for (let current = node; current; current = current.parentNode)
        if (current === camp) return true;
      return false;
    };
    const find = (tag, test) =>
      elements.find(
        (node) =>
          node.tagName === tag &&
          inside(node) &&
          visibleRepairElement(node) &&
          test(node),
      );
    const expected = readRepairHTML(ref.lines.join("\n")).nodes;
    const expectedLabel = htmlText(
      expected.find((node) => node.tagName === "label"),
    );
    const inputType = attrs(
      expected.find((node) => node.tagName === "input"),
    ).type;
    const expectedInput = (node) =>
      (attrs(node).type || "text").toLowerCase() === inputType &&
      Object.hasOwn(attrs(node), "required") &&
      !Object.hasOwn(attrs(node), "disabled") &&
      !Object.hasOwn(attrs(node), "readonly") &&
      attrs(node).id;
    const input = find("input", expectedInput);
    const linkedLabel = find(
      "label",
      (node) =>
        htmlText(node) === expectedLabel &&
        find(
          "input",
          (field) =>
            Boolean(attrs(node).for) &&
            attrs(field).id === attrs(node).for &&
            (!input || expectedInput(field)),
        ),
    );
    const ids = elements.map((node) => attrs(node).id).filter(Boolean);
    const safe = !elements.some(
      (node) =>
        [
          "script",
          "style",
          "iframe",
          "object",
          "embed",
          "base",
          "link",
          "meta",
          "template",
        ].includes(node.tagName) ||
        (node.attrs || []).some(
          (attr) =>
            attr.name.startsWith("on") ||
            /^(?:javascript|vbscript):/i.test(attr.value.trim()),
        ),
    );
    const checks = [
      {
        label: "Readable camp screen and valid HTML",
        passed:
          Boolean(camp) &&
          !errors.length &&
          safe &&
          new Set(ids).size === ids.length,
        message:
          "Keep a visible camp section with valid HTML, unique identifiers and no scripts or hidden replacement content.",
      },
      {
        label: "Camp heading",
        passed: Boolean(find("h1", (node) => htmlText(node) === ref.title)),
        message: `The visible heading must read “${ref.title}”.`,
      },
      {
        label: "Supporting paragraph",
        passed: Boolean(
          find("p", (node) => htmlText(node) === "Join your expedition crew."),
        ),
        message: "Include the supporting paragraph: Join your expedition crew.",
      },
      {
        label: `Required ${inputType} input`,
        passed: Boolean(input),
        message: `Use an enabled input with type="${inputType}", an id and required. A name attribute does not set the input type.`,
      },
      {
        label: "Label linked to the input",
        passed: Boolean(linkedLabel),
        message: `Use the label “${expectedLabel}” and match its for attribute to the input's id.`,
      },
      {
        label: "Join button",
        passed: Boolean(
          find(
            "button",
            (node) =>
              attrs(node).type?.toLowerCase() === "button" &&
              !Object.hasOwn(attrs(node), "disabled") &&
              htmlText(node) === `Join ${ref.title}`,
          ),
        ),
        message: `Keep an enabled button with type="button" and text “Join ${ref.title}”.`,
      },
      {
        label: "Accessible ready status",
        passed: Boolean(
          find(
            "output",
            (node) =>
              attrs(node)["aria-live"]?.toLowerCase() === "polite" &&
              htmlText(node) === "Ready to explore",
          ),
        ),
        message:
          "Include Ready to explore in an output with aria-live=" + '"polite".',
      },
    ];
    const observedInput = find("input", () => true),
      observedLabel = find("label", () => true),
      observedHeading = find("h1", () => true),
      observedParagraph = find("p", () => true),
      observedButton = find("button", () => true),
      observedOutput = find("output", () => true);
    const value = (node) =>
      node
        ? htmlText(node).slice(0, 160) || "empty text"
        : "not found inside the visible camp section";
    const inputAttrs = observedInput ? attrs(observedInput) : {};
    const details = [
      {
        found: !camp
          ? "A visible section with the camp class was not found."
          : errors.length
            ? "The HTML parser found invalid or duplicate attributes."
            : !safe
              ? "The screen contains script, style or embedded content outside this repair's requirements."
              : "More than one element uses the same id.",
        expected:
          "A visible camp section with valid HTML and unique identifiers.",
        why: "The required controls must belong to one accessible screen. Duplicate identifiers can link labels to the wrong control.",
        fix: "Keep the camp section visible, correct invalid HTML and use each id only once. Then run checks again.",
      },
      {
        found: `Heading: ${value(observedHeading)}.`,
        expected: `A visible h1 reading “${ref.title}”.`,
        why: "The heading identifies the camp screen; a label or button does not replace the page heading.",
        fix: `Check the heading's element and text against “${ref.title}”, then run checks again.`,
      },
      {
        found: `Supporting paragraph: ${value(observedParagraph)}.`,
        expected: "A visible paragraph reading “Join your expedition crew.”",
        why: "This introduction is a separate task requirement. Having the correct heading, button and status does not satisfy the paragraph check.",
        fix: "Include the required introduction as a paragraph inside the camp section. Keep its text intact and run checks again.",
      },
      {
        found: observedInput
          ? `Input id: ${inputAttrs.id || "missing"}; type: ${inputAttrs.type || "not set (the browser defaults to text)"}; required: ${Object.hasOwn(inputAttrs, "required") ? "present" : "missing"}; ${Object.hasOwn(inputAttrs, "disabled") ? "disabled" : "enabled"}; ${Object.hasOwn(inputAttrs, "readonly") ? "read-only" : "editable"}.`
          : "No visible input was found inside the camp section.",
        expected: `An editable, enabled ${inputType} input with a unique id and the required attribute.`,
        why: `The browser uses type to decide what kind of value to validate. name only names submitted data; name="${inputType}" does not make it a ${inputType} input. required prevents an empty value.`,
        fix: `Check the input's type="${inputType}", id and required attributes. Remove disabled or readonly if present, preserve its label connection and run checks again.`,
      },
      {
        found: observedLabel
          ? `Label text: “${value(observedLabel)}”; for: ${attrs(observedLabel).for || "missing"}.`
          : "No visible label was found inside the camp section.",
        expected: `The label “${expectedLabel}” linked to the required input by matching for and id values.`,
        why: "A nearby label is not automatically linked to an input. An explicit connection lets keyboard and screen-reader users identify the field.",
        fix: "Compare the label's for value with the input's id, including spelling and case. Keep the expected label text and run checks again.",
      },
      {
        found: observedButton
          ? `Button text: “${value(observedButton)}”; type: ${attrs(observedButton).type || "not set (defaults to submit in a form)"}.`
          : "No visible button was found inside the camp section.",
        expected: `An enabled button with type="button" and text “Join ${ref.title}”.`,
        why: "A button with another label or an implicit submit action does not meet this screen's action requirement.",
        fix: "Check the button's text and type, ensure it is enabled, and run checks again.",
      },
      {
        found: observedOutput
          ? `Output text: “${value(observedOutput)}”; aria-live: ${attrs(observedOutput)["aria-live"] || "missing"}.`
          : "No visible output was found inside the camp section.",
        expected:
          'An output reading “Ready to explore” with aria-live="polite".',
        why: "A live status helps assistive technology announce updates without interrupting the user. Plain visible text alone does not supply that behaviour.",
        fix: "Check the output element, its status text and its polite live-region attribute, then run checks again.",
      },
    ];
    return {
      passed: checks.every((check) => check.passed),
      checks: checks.map((check, index) => ({
        ...check,
        message: check.passed ? undefined : check.message,
        target: check.passed
          ? undefined
          : {
              file: "camp.html",
              field:
                check.label === `Required ${inputType} input`
                  ? `${expectedLabel} input`
                  : check.label,
            },
        details: check.passed ? undefined : details[index],
      })),
    };
  } catch (error) {
    return {
      passed: false,
      checks: [{ label: String(error.message).slice(0, 240), passed: false }],
    };
  }
}
export function assemblePuzzle(work, answers) {
  if (
    !answers ||
    typeof answers !== "object" ||
    Array.isArray(answers) ||
    Object.keys(answers).some((k) => !work.gaps.includes(Number(k)))
  )
    throw Error("Fill only your assigned missing lines.");
  return referencePuzzle(work.level, work.slot)
    .lines.map((line, index) => {
      if (!work.gaps.includes(index)) return line;
      const value = answers[index];
      if (
        typeof value !== "string" ||
        value.length > 400 ||
        /[\r\n]/.test(value)
      )
        throw Error("Enter one code line in each gap (up to 400 characters).");
      return value;
    })
    .join("\n");
}
// A bounded AST interpreter, not eval/vm: learner code cannot access server globals or execute calls.
function interpret(source, input, functionName) {
  const ast = babel.transform(source, { ast: true, code: false }).ast;
  if (
    ast.program.body.length !== 1 ||
    ast.program.body[0].type !== "FunctionDeclaration"
  )
    throw Error("Keep the one supplied function.");
  const fn = ast.program.body[0];
  if (
    fn.id.name !== functionName ||
    fn.params.length !== 1 ||
    fn.params[0].type !== "Identifier"
  )
    throw Error("Keep the supplied function signature.");
  const vars = Object.create(null);
  vars[fn.params[0].name] = input;
  let budget = 150;
  function expr(node) {
    if (!node || --budget < 0) throw Error("Use a small numeric expression.");
    if (node.type === "NumericLiteral") return node.value;
    if (node.type === "Identifier" && Object.hasOwn(vars, node.name))
      return vars[node.name];
    if (node.type === "UnaryExpression" && ["+", "-"].includes(node.operator))
      return node.operator === "-"
        ? -expr(node.argument)
        : +expr(node.argument);
    if (node.type === "BinaryExpression") {
      const a = expr(node.left),
        b = expr(node.right);
      switch (node.operator) {
        case "+":
          return a + b;
        case "-":
          return a - b;
        case "*":
          return a * b;
        case "/":
          return a / b;
        case ">":
          return a > b;
        case "<":
          return a < b;
        case ">=":
          return a >= b;
        case "<=":
          return a <= b;
        case "===":
          return a === b;
      }
    }
    if (node.type === "ConditionalExpression")
      return expr(node.test) ? expr(node.consequent) : expr(node.alternate);
    if (
      node.type === "CallExpression" &&
      node.callee.type === "MemberExpression" &&
      !node.callee.computed &&
      node.callee.object.name === "Math" &&
      ["max", "min", "abs"].includes(node.callee.property.name) &&
      node.arguments.length <= 3
    )
      return Math[node.callee.property.name](...node.arguments.map(expr));
    throw Error(
      "Use numbers, local variables, arithmetic, comparisons or Math.max/min/abs in this exercise.",
    );
  }
  for (const stmt of fn.body.body) {
    if (stmt.type === "VariableDeclaration")
      for (const decl of stmt.declarations) {
        if (decl.id.type !== "Identifier" || Object.hasOwn(vars, decl.id.name))
          throw Error("Use distinct local variable names.");
        vars[decl.id.name] = expr(decl.init);
      }
    else if (stmt.type === "ReturnStatement") return expr(stmt.argument);
    else
      throw Error(
        "This repair needs only local declarations and a return statement.",
      );
  }
  throw Error("Return the computed count.");
}
export function checkPuzzle(work, answers) {
  try {
    const source = assemblePuzzle(work, answers);
    if (work.gaps.some((i) => !answers[i]?.trim()))
      return {
        passed: false,
        checks: [{ label: "Fill both missing lines", passed: false }],
      };
    if (work.level === 1)
      return { ...checkInvestigation(work, source), preview: source };
    const ref = referencePuzzle(work.level, work.slot);
    const checks = [0, 7, -20, 0.5, 100, 1000].map((input, index) => ({
      label: [
        "Zero input",
        "Normal input",
        "Below-zero boundary",
        "Fractional input",
        "Larger input",
        "Upper-bound case",
      ][index],
      passed:
        interpret(source, input, ref.functionName) === ref.expected(input),
    }));
    return { passed: checks.every((c) => c.passed), checks };
  } catch (e) {
    return {
      passed: false,
      checks: [{ label: String(e.message).slice(0, 240), passed: false }],
    };
  }
}
