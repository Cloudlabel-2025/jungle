// Public investigation guidance: file relationships and behaviour, never
// replacement statements, missing offsets or a repaired source listing.
export function foundationInvestigation(task, guide, files) {
  if (!task || !guide) return undefined;
  const routes = {
    html: [
      ["public/learning-client.js", "See how the assigned screen is opened."],
      ["public/assignment.json", "Read the scenario and expected behaviour."],
    ],
    css: [
      ["public/css-preview.html", "See the elements the stylesheet controls."],
      ["public/learning-client.js", "See how the layout preview is opened."],
    ],
    express: [
      [
        "server/learning-router.js",
        "Trace how this route is mounted in the application.",
      ],
      ["server/app.js", "See where request parsing and routers are connected."],
    ],
    react: [
      [
        "ui/main.jsx",
        "See how this component is mounted in the camp interface.",
      ],
      [
        task.id === "react-effect" || task.id === "react-recovery"
          ? "server/app.js"
          : "public/index.html",
        "Trace the component's connection to the surrounding application.",
      ],
    ],
    function: [
      [
        "public/assignment.json",
        "Read the input and expected result for your task.",
      ],
      [
        task.role === "FRONTEND"
          ? "public/learning-client.js"
          : "server/learning-router.js",
        task.role === "FRONTEND"
          ? "Trace the browser action that calls your function."
          : "Trace the request that calls your function and returns its result.",
      ],
    ],
  };
  const related = (routes[task.kind] || routes.function)
    .filter(([path]) => Object.hasOwn(files, path) && path !== task.file)
    .slice(0, 2);
  const verify =
    task.kind === "react" ? "test/react.test.js" : "test/learning.test.js";
  const requirements = [...guide.requirements];
  requirements.push(
    "Keep the supplied element IDs, field names, exports and routes unchanged; repair the behaviour rather than rewriting the project.",
  );
  requirements.push(
    "Data-transform functions must leave their original inputs unchanged; browser event handlers update their supplied output control. Preserve supplied shared files and tests. Keep each file within 80,000 characters and the project within 180,000 characters, without null characters.",
    "Test runtime and Check solution use the same behaviour, boundary and project-integrity checks on the selected code. Passing checks does not submit the task; submit your private draft separately.",
    "To submit, pass the checks and write a 30–2000 character explanation of what you repaired and why it works. After all assigned tasks are accepted, wait for the team's remaining tasks and CC/MC level review.",
  );
  if (task.id === "camp-layout")
    requirements.push(
      "Cards should fit into columns at least 220px wide, with 1rem spacing. Keyboard focus needs a 3px outline in the supplied theme green (#b4d989).",
    );
  if (task.id === "semantic-camp")
    requirements.push(
      "The name control is labelled 'Crew name'; the result starts at 'Ready'. Keep the existing heading and page content.",
    );
  if (task.id === "schema-defaults")
    requirements.push(
      "Return a new document without changing the original input; keep existing values and unrelated fields.",
    );
  if (task.id === "express-params")
    requirements.push(
      "Names with surrounding spaces should receive a clean welcome response. Send the response without replacing its methods.",
    );
  if (task.id === "media-type")
    requirements.push(
      "Ignore letter case, surrounding whitespace and media-type parameters; a missing value must be handled safely.",
    );
  if (task.id === "safe-text")
    requirements.push(
      "Keep ordinary text readable while escaping markup characters and both kinds of quotation marks.",
    );
  return {
    title: task.title,
    symptom: `The supplied ${task.kind === "react" ? "component" : task.kind === "express" ? "endpoint" : task.kind === "css" ? "layout" : task.kind === "html" ? "screen" : "function"} does not yet fulfil this mission. Observe it and trace what causes the difference.`,
    goal: guide.requirements[0],
    requirements,
    observe: guide.observe,
    files: [
      {
        path: task.file,
        role: "repair",
        purpose:
          "Your repair belongs here. Read the whole file before changing it.",
      },
      ...related.map(([path, purpose]) => ({ path, role: "context", purpose })),
      ...(Object.hasOwn(files, verify)
        ? [
            {
              path: verify,
              role: "verify",
              purpose:
                "Read the checks for this task, then test your repair. Do not change the tests.",
            },
          ]
        : []),
    ],
    flow:
      task.kind === "react"
        ? "Player action → component state → rendered result"
        : task.kind === "css" || task.kind === "html"
          ? "Screen structure → presentation and accessibility → visible behaviour"
          : "Input → processing in your assigned file → returned result",
  };
}
