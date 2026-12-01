// Parse source as data. No eval, VM, imports or learner callbacks execute here.
import babel from "@babel/standalone";
import postcss from "postcss";
import {
  canonicalRepairHTML,
  readRepairHTML,
  htmlAttributes,
  htmlText,
} from "./academy-html.js";
const { types: t } = babel.packages;
const traverse = babel.packages.traverse.default;
const omitted = new Set([
  "start",
  "end",
  "loc",
  "extra",
  "leadingComments",
  "trailingComments",
  "innerComments",
  "comments",
  "tokens",
  "shorthand",
]);
const serialize = (value) =>
  JSON.stringify(
    stable(
      JSON.parse(
        JSON.stringify(value, (key, value) =>
          omitted.has(key) ? undefined : value,
        ),
      ),
    ),
  );
const stable = (value) =>
  Array.isArray(value)
    ? value.map(stable)
    : value && typeof value === "object"
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, stable(value[key])]),
        )
      : value;
function cssValue(value) {
  if (!value || value.includes("\\")) return value;
  let quote = null,
    result = "";
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (quote) {
      result += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      result += char;
      continue;
    }
    if (/[(),]/.test(char)) {
      result = result.trimEnd() + char;
      while (/\s/.test(value[i + 1] || "~")) i++;
    } else result += char;
  }
  return result.trim();
}
export function parseFoundationJS(source) {
  return babel.transform(source, {
    ast: true,
    code: false,
    sourceType: "module",
    parserOpts: { plugins: ["jsx"] },
  }).ast;
}

// A text-name task accepts an optional null/undefined-to-empty guard. Its
// declared input is text. Inline only pure string expressions, not arbitrary
// calls or statements whose effects/order could change the result.
function normalizeTextRepair(ast) {
  const fn = ast.program.body.find((n) =>
    t.isExportDefaultDeclaration(n),
  )?.declaration;
  if (
    !t.isFunctionDeclaration(fn) ||
    fn.params.length !== 1 ||
    !t.isIdentifier(fn.params[0])
  )
    return;
  const input = fn.params[0].name,
    env = new Map([[input, t.identifier(input)]]);
  function pure(node) {
    if (t.isIdentifier(node))
      return env.has(node.name) ? t.cloneNode(env.get(node.name), true) : null;
    if (t.isStringLiteral(node) || t.isRegExpLiteral(node))
      return t.cloneNode(node, true);
    if (
      t.isCallExpression(node) &&
      t.isIdentifier(node.callee, { name: "String" }) &&
      node.arguments.length === 1
    ) {
      const arg = pure(node.arguments[0]);
      return arg ? t.callExpression(t.identifier("String"), [arg]) : null;
    }
    if (
      t.isCallExpression(node) &&
      t.isMemberExpression(node.callee) &&
      !node.callee.computed &&
      t.isIdentifier(node.callee.property, { name: "replace" }) &&
      node.arguments.length === 2
    ) {
      const object = pure(node.callee.object),
        [pattern, callback] = node.arguments;
      if (
        !object ||
        !t.isRegExpLiteral(pattern) ||
        !t.isArrowFunctionExpression(callback) ||
        callback.params.length !== 1 ||
        !t.isIdentifier(callback.params[0])
      )
        return null;
      const body =
        t.isBlockStatement(callback.body) &&
        callback.body.body.length === 1 &&
        t.isReturnStatement(callback.body.body[0])
          ? callback.body.body[0].argument
          : callback.body;
      if (
        !t.isMemberExpression(body) ||
        !body.computed ||
        !t.isIdentifier(body.property, { name: callback.params[0].name }) ||
        !t.isObjectExpression(body.object)
      )
        return null;
      if (
        !body.object.properties.every(
          (p) =>
            t.isObjectProperty(p) &&
            !p.computed &&
            (t.isStringLiteral(p.key) || t.isIdentifier(p.key)) &&
            t.isStringLiteral(p.value),
        )
      )
        return null;
      return t.callExpression(
        t.memberExpression(object, t.identifier("replace")),
        [
          t.cloneNode(pattern),
          t.arrowFunctionExpression(
            [t.cloneNode(callback.params[0])],
            t.cloneNode(body, true),
          ),
        ],
      );
    }
    return null;
  }
  const body = [...fn.body.body];
  const guard = body[0];
  if (
    t.isIfStatement(guard) &&
    !guard.alternate &&
    t.isBinaryExpression(guard.test, { operator: "==" }) &&
    t.isIdentifier(guard.test.left, { name: input }) &&
    t.isNullLiteral(guard.test.right)
  ) {
    const result =
      t.isBlockStatement(guard.consequent) && guard.consequent.body.length === 1
        ? guard.consequent.body[0]
        : guard.consequent;
    if (
      t.isReturnStatement(result) &&
      t.isStringLiteral(result.argument, { value: "" })
    )
      body.shift();
  }
  for (let i = 0; i < body.length - 1; i++) {
    const declaration = body[i];
    if (
      !t.isVariableDeclaration(declaration, { kind: "const" }) ||
      declaration.declarations.length !== 1
    )
      return;
    const { id, init } = declaration.declarations[0],
      value = pure(init);
    if (!t.isIdentifier(id) || !value) return;
    env.set(id.name, value);
  }
  const result = body.at(-1);
  if (!t.isReturnStatement(result)) return;
  const expression = pure(result.argument);
  if (expression) fn.body.body = [t.returnStatement(expression)];
}

// This task consumes a plain JSON document. Resolve only side-effect-free
// record expressions, so an inline return and named intermediate values have
// the same contract. Unsupported statements remain unverified; nothing runs.
function normalizeSchemaDefaults(ast) {
  const exported = ast.program.body.find((node) =>
    t.isExportDefaultDeclaration(node),
  );
  const fn = exported?.declaration;
  if (
    !(t.isFunctionDeclaration(fn) || t.isArrowFunctionExpression(fn)) ||
    fn.async ||
    fn.generator ||
    fn.params.length !== 1 ||
    !t.isIdentifier(fn.params[0])
  )
    return;
  const input = fn.params[0].name,
    env = new Map([[input, t.identifier(input)]]);
  function pure(node) {
    if (t.isIdentifier(node))
      return env.has(node.name) ? t.cloneNode(env.get(node.name), true) : null;
    if (
      t.isBooleanLiteral(node) ||
      t.isStringLiteral(node) ||
      t.isNullLiteral(node) ||
      t.isNumericLiteral(node)
    )
      return t.cloneNode(node, true);
    if (t.isMemberExpression(node)) {
      const object = pure(node.object),
        key =
          !node.computed && t.isIdentifier(node.property)
            ? node.property.name
            : node.computed && t.isStringLiteral(node.property)
              ? node.property.value
              : null;
      if (
        !t.isIdentifier(object, { name: input }) ||
        !["archived", "status"].includes(key)
      )
        return null;
      return t.memberExpression(object, t.identifier(key));
    }
    if (t.isLogicalExpression(node, { operator: "??" })) {
      const left = pure(node.left),
        right = pure(node.right);
      return left && right ? t.logicalExpression("??", left, right) : null;
    }
    if (t.isObjectExpression(node)) {
      const properties = [];
      let spread = false;
      const keys = new Set();
      for (const property of node.properties) {
        if (t.isSpreadElement(property)) {
          const value = pure(property.argument);
          if (
            spread ||
            properties.length ||
            !t.isIdentifier(value, { name: input })
          )
            return null;
          properties.push(t.spreadElement(value));
          spread = true;
        } else if (t.isObjectProperty(property) && !property.computed) {
          const key = t.isIdentifier(property.key)
            ? property.key.name
            : t.isStringLiteral(property.key)
              ? property.key.value
              : null;
          const value = pure(property.value);
          if (
            !spread ||
            !["archived", "status"].includes(key) ||
            keys.has(key) ||
            !value
          )
            return null;
          keys.add(key);
          properties.push(t.objectProperty(t.stringLiteral(key), value));
        } else return null;
      }
      if (!spread) return null;
      // Only these two JSON record fields are order-insensitive; never reorder
      // spreads, duplicate keys or arbitrary JS object expressions.
      return t.objectExpression([
        properties[0],
        ...properties
          .slice(1)
          .sort((a, b) => a.key.value.localeCompare(b.key.value)),
      ]);
    }
    return null;
  }
  const body = t.isBlockStatement(fn.body)
    ? fn.body.body
    : [t.returnStatement(fn.body)];
  for (const declaration of body.slice(0, -1)) {
    if (
      !t.isVariableDeclaration(declaration) ||
      !["const", "let"].includes(declaration.kind)
    )
      return;
    for (const variable of declaration.declarations) {
      if (!t.isIdentifier(variable.id) || env.has(variable.id.name)) return;
      const value = pure(variable.init);
      if (!value) return;
      env.set(variable.id.name, value);
    }
  }
  const last = body.at(-1);
  if (!t.isReturnStatement(last)) return;
  const value = pure(last.argument);
  if (!t.isObjectExpression(value)) return;
  exported.declaration = t.functionDeclaration(
    null,
    [t.cloneNode(fn.params[0])],
    t.blockStatement([t.returnStatement(value)]),
  );
  traverse(ast, {
    Program(p) {
      p.scope.crawl();
    },
  });
}

export function canonicalFoundationSource(path, source, task) {
  if (path.endsWith(".html")) return canonicalRepairHTML(source);
  if (/\.(?:js|jsx)$/.test(path)) {
    const ast = parseFoundationJS(source);
    if (task?.id === "safe-text" && path === task.file)
      normalizeTextRepair(ast);
    if (
      (task?.id === "schema-defaults" && path === task.file) ||
      path === "server/missions/database/schema-defaults.js"
    )
      normalizeSchemaDefaults(ast);
    traverse(ast, {
      TemplateLiteral(p) {
        if (
          !p.node.expressions.length &&
          p.node.quasis[0].value.cooked !== null
        )
          p.replaceWith(t.stringLiteral(p.node.quasis[0].value.cooked));
      },
      ObjectProperty(p) {
        if (!p.node.computed && t.isIdentifier(p.node.key))
          p.node.key = t.stringLiteral(p.node.key.name);
      },
      VariableDeclaration(p) {
        if (
          p.node.kind === "let" &&
          p.node.declarations.every(
            (d) =>
              t.isIdentifier(d.id) && p.scope.getBinding(d.id.name)?.constant,
          )
        )
          p.node.kind = "const";
      },
      FunctionDeclaration(p) {
        if (
          t.isExportDefaultDeclaration(p.parent) &&
          p.node.id &&
          !p.scope.getBinding(p.node.id.name)?.referenced
        )
          p.node.id = null;
      },
    });
    let scopeIndex = 0;
    traverse(ast, {
      Scopable(p) {
        const scope = p.scope;
        if (scope.__contractNormalized) return;
        scope.__contractNormalized = true;
        const index = scopeIndex++;
        let bindingIndex = 0;
        for (const [name, binding] of Object.entries(scope.bindings)) {
          if (binding.path.findParent((p) => p.isExportNamedDeclaration()))
            continue;
          // Scope-aware renaming preserves object keys, exports and shadowing.
          scope.rename(name, `__contract_${index}_${bindingIndex++}`);
        }
      },
    });
    return serialize(ast.program);
  }
  if (path.endsWith(".json")) return JSON.stringify(stable(JSON.parse(source)));
  if (path.endsWith(".css")) {
    const root = postcss.parse(source);
    function nodeValue(node) {
      if (node.type === "comment") return null;
      const children = (node.nodes || []).filter((n) => n.type !== "comment");
      // Keep cascade/rule order and overlapping shorthand/longhand order.
      const families = children.map((n) => n.prop?.split("-")[0]);
      if (
        children.every((n) => n.type === "decl" && !n.prop.startsWith("--")) &&
        new Set(families).size === children.length
      )
        children.sort((a, b) => a.prop.localeCompare(b.prop));
      return [
        node.type,
        node.selector,
        node.prop,
        cssValue(node.value),
        node.important === true,
        node.name,
        node.params,
        children.map(nodeValue),
      ];
    }
    return JSON.stringify(nodeValue(root));
  }
  return source
    .replace(/<!--[^]*?-->/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const requirementCache = new Map();
export function foundationTaskRequirements(task, guide) {
  if (!task) return [];
  const key = JSON.stringify([
    task.id,
    task.file,
    task.source,
    task.args,
    task.request,
    task.status,
    task.expected,
    guide?.requirements,
  ]);
  const cached = requirementCache.get(key);
  if (cached) return [...cached];
  const requirements = [
    ...(guide?.requirements || [task.goal]),
    `Repair ${task.file}. Keep the supplied export/interface and unrelated crew files and tests intact.`,
  ];
  if (task.kind === "html") {
    for (const node of readRepairHTML(task.source).nodes) {
      const attrs = htmlAttributes(node),
        content = htmlText(node);
      if (["h1", "label", "output", "input", "button"].includes(node.tagName))
        requirements.push(
          `${node.tagName}${attrs.id ? ` #${attrs.id}` : ""}: ${Object.entries(
            attrs,
          )
            .map(([k, v]) => `${k}${v ? `="${v}"` : " (present)"}`)
            .join(
              ", ",
            )}${content ? `; text: ${JSON.stringify(content)}` : ""}.`,
        );
    }
  }
  if (task.kind === "css")
    postcss.parse(task.source).walkRules((rule) =>
      requirements.push(
        `${rule.selector}: ${rule.nodes
          .filter((n) => n.type === "decl")
          .map(
            (n) => `${n.prop}: ${n.value}${n.important ? " !important" : ""}`,
          )
          .join("; ")}.`,
      ),
    );
  if (task.kind === "react") {
    const text = new Set();
    traverse(parseFoundationJS(task.source), {
      JSXText(p) {
        const value = p.node.value.replace(/\s+/g, " ").trim();
        if (value) text.add(value);
      },
    });
    if (text.size)
      requirements.push(
        `Keep these visible control labels/status text: ${[...text].map((v) => JSON.stringify(v)).join(", ")}. Preserve the supplied component's interaction and accessible labels, not just its first render.`,
      );
  }
  if (task.request)
    requirements.push(
      `Request: ${task.request.method} /api/mission/${task.id}${task.request.path}${task.request.body ? `; JSON body ${JSON.stringify(task.request.body)}` : ""}. Return HTTP ${task.status} and ${JSON.stringify(task.expected)}.`,
    );
  else if (
    task.args &&
    task.expected !== undefined &&
    !["html", "css", "react"].includes(task.kind)
  )
    requirements.push(
      `Example input: ${JSON.stringify(task.args[0])}. Required return value: ${JSON.stringify(task.expected)}. Preserve the value types and property names.`,
    );
  if (task.id === "express-params")
    requirements.push(
      "Trim whitespace from the name parameter. A name containing surrounding spaces must still return the same clean welcome value. Send JSON by calling the response method; do not replace the method itself.",
    );
  if (task.id === "schema-defaults")
    requirements.push(
      "Return a NEW document; leave the supplied input object unchanged. Default archived to false and status to 'open' only when absent/null. Preserve explicit false and other supplied fields.",
    );
  if (task.id === "safe-text")
    requirements.push(
      "Input is a text name. Escape &, <, >, double quotes and apostrophes as &amp;, &lt;, &gt;, &quot; and &#39;. Keep the remaining text intact; an optional null/undefined-to-empty guard is allowed.",
    );
  if (task.id === "media-type")
    requirements.push(
      "Treat a missing media type as empty text. Ignore parameters after ';', trim surrounding spaces and compare case-insensitively. Return {ok:true,status:200} for application/json, otherwise {ok:false,status:415}.",
    );
  const result = [...new Set(requirements)];
  if (requirementCache.size >= 128)
    requirementCache.delete(requirementCache.keys().next().value);
  requirementCache.set(key, result);
  return [...result];
}

export function foundationMismatch(task, path, source) {
  let found =
      "The parsed implementation differs from the supported automatic contract. Its running output has not been tested by this check.",
    field = "Automatic contract verification";
  if (path !== task?.file)
    return {
      field: "Unrelated project file",
      found: "A supplied file outside this task was changed.",
      fix: `Undo unrelated edits in ${path}, keeping your repair in ${task?.file || "the assigned file"}. Do not edit tests or another player's module.`,
    };
  const ast = /\.(js|jsx)$/.test(path) ? parseFoundationJS(source) : null;
  if (task.id === "express-params" && ast)
    traverse(ast, {
      AssignmentExpression(p) {
        if (
          t.isMemberExpression(p.node.left) &&
          t.isIdentifier(p.node.left.property, { name: "json" })
        ) {
          field = "JSON response method";
          found =
            "The code assigns a value to the response's json method. That replaces the method instead of sending a JSON response.";
        }
      },
    });
  let inputBinding;
  if (task.id === "schema-defaults" && ast)
    traverse(ast, {
      Function(p) {
        if (
          t.isExportDefaultDeclaration(p.parent) &&
          t.isIdentifier(p.node.params[0])
        )
          inputBinding = p.scope.getBinding(p.node.params[0].name);
      },
      AssignmentExpression(p) {
        if (
          inputBinding &&
          t.isMemberExpression(p.node.left) &&
          t.isIdentifier(p.node.left.object) &&
          p.scope.getBinding(p.node.left.object.name) === inputBinding
        ) {
          field = "Input document immutability";
          found =
            "The code assigns defaults directly onto the supplied input object. The contract requires the original object to remain unchanged.";
        }
      },
    });
  return {
    field,
    found,
    fix: "Compare the detailed requirements and example input/return value for this file. Run the isolated runtime tests to check behaviour, then run the submission checks again. Equivalent expressions are supported where the checker can establish the same contract; a different preview alone does not verify every requirement.",
  };
}
