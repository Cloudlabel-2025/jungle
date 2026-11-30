// Never import this module into a client component: reference code stays on the server.
import { createHash } from "node:crypto";
import babel from "@babel/standalone";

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
    const passed =
      JSON.stringify(htmlTokens(source)) ===
      JSON.stringify(
        htmlTokens(referencePuzzle(1, work.slot).lines.join("\n")),
      );
    return {
      passed,
      checks: [
        { label: "Screen structure, content and accessible controls", passed },
      ],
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
// Parse HTML into canonical tags/attributes, accepting quote style and attribute order.
function htmlTokens(source) {
  const parts = source.match(/<[^>]*>|[^<]+/g) || [];
  return parts
    .map((part) => {
      if (!part.startsWith("<")) return part.trim().replace(/\s+/g, " ");
      const m = part.match(/^<(\/?)([a-z][a-z0-9-]*)([\s\S]*?)(\/?)>$/i);
      if (!m) throw Error("Check your HTML syntax.");
      const attrs = [],
        tail = m[3];
      const re =
        /\s+([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s'"=<>`]+)))?/g;
      let a,
        end = 0;
      while ((a = re.exec(tail))) {
        if (tail.slice(end, a.index).trim())
          throw Error("Check attribute syntax.");
        const name = a[1].toLowerCase();
        let value = a[2] ?? a[3] ?? a[4] ?? true;
        if (
          ["required", "disabled", "checked", "multiple", "readonly"].includes(
            name,
          )
        )
          value = true;
        if (name === "type" && typeof value === "string")
          value = value.toLowerCase();
        attrs.push([name, value]);
        end = re.lastIndex;
      }
      if (tail.slice(end).trim()) throw Error("Check attribute syntax.");
      return JSON.stringify([
        m[1],
        m[2].toLowerCase(),
        attrs.sort((a, b) => a[0].localeCompare(b[0])),
      ]);
    })
    .filter(Boolean);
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
    if (work.level === 1) {
      const passed =
        JSON.stringify(htmlTokens(source)) ===
        JSON.stringify(
          htmlTokens(referencePuzzle(1, work.slot).lines.join("\n")),
        );
      return {
        passed,
        checks: [
          {
            label: "Screen structure, content and accessible controls",
            passed,
          },
        ],
        preview: source,
      };
    }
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
