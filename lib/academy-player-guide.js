const repairSubmit = [
  "Fill both code gaps and pass Run checks.",
  "Explain one repaired line in at least 30 characters, then click Complete repair.",
];
const buildSubmit = [
  "Save your own contribution in Project studio before submitting.",
  "Describe what you built (at least 30 characters), include real test evidence (at least 20 characters) and your own commit/pull-request link from the repository assigned by CC/MC. The team repository URL is automatic.",
  "Click Submit saved feature for review. Read your Guide's feedback and resubmit if changes are requested.",
];
export const academyPlayerGuides = [
  {
    number: 1,
    where: "Code Lab → Level 1 investigation → camp.html.",
    steps: [
      "Open Level 1 in Code Lab from the map, or choose Level 1 investigation from the Code Lab page. Click Play or Continue to open your assigned file.",
      "Read the screen's goal and inspect the complete damaged HTML file and preview. The two removed lines have no markers or revealed positions.",
      "Identify what is missing and type the repairs in the right places. You can edit the full file; the assessed editor blocks copy/paste and dragging.",
      "Look at the camp-screen preview. Click Run checks and use each failed check to adjust your code.",
      "When the checks pass, explain what one repaired line does and why it belongs there. Click Complete repair.",
      "If you own more than one repair, continue the next assigned task. Your crew clears the level when all five core repairs are accepted.",
    ],
    submit: [
      "Repair the continuous HTML file in Code Lab and pass Run checks.",
      repairSubmit[1],
    ],
    stuck: [
      "Read the structure and match labels to their inputs. Compare the preview with the task's goal to investigate what is missing.",
      "Writing your explanation after passing checks is allowed. Editing code requires fresh checks.",
    ],
  },
  {
    number: 2,
    where: "The JavaScript repair editor inside Level 2.",
    steps: [
      "Complete Level 1 with your crew, then open Level 2 and click Play or Continue.",
      "Read your function's goal. Trace how its inputs should produce an output.",
      "Type the two missing JavaScript lines into your own task.",
      "Click Run checks. Inspect normal cases and boundary cases, such as zero or negative inputs, rather than guessing from one example.",
      "Fix any failures, rerun the checks and explain how one repaired line changes the output.",
      "Click Complete repair and finish any other repairs assigned to you. The next level opens after the crew's five core tasks are accepted.",
    ],
    submit: repairSubmit,
    stuck: [
      "Check return values, variable names and the order of calculations.",
      "A passing alternative expression is valid; you do not need to reproduce a hidden model answer.",
    ],
  },
  {
    number: 3,
    where:
      "Project studio → camp.html, src/camp.css and src/camp.js; preview /camp.html.",
    steps: [
      "Open Level 3 after the two repair levels. Find the feature assigned to you, such as Notes or Events.",
      "Open Project studio and inspect the shared starter project before changing files.",
      "Build your feature's headings, labelled controls and empty state in camp.html. Add your own styling in src/camp.css.",
      "Use the imported Bootstrap grid, spacing and components to make the screen work on phones and desktops.",
      "Run the preview and open /camp.html. Test resizing and keyboard navigation.",
      "Click Save my contribution. Return to the mission and submit the saved feature with repository and test evidence for Guide review.",
    ],
    submit: buildSubmit,
    stuck: [
      "Keep your change focused on your feature and coordinate edits to shared files.",
      "If a teammate saved a newer project version, retain your draft, load the latest code and merge your changes.",
    ],
  },
  {
    number: 4,
    where: "Project studio → your prototype's JavaScript and HTML files.",
    steps: [
      "Continue the feature you built in Level 3; keep the shared project's working screens.",
      "Represent a record with an object and several records with an array. Use stable identifiers.",
      "Connect form and button events so players can create, filter and update local records.",
      "Validate input before changing records. Show understandable empty and error states.",
      "Test a normal journey plus at least three boundary cases, including blank or invalid input.",
      "Save your contribution and return to the mission. Submit your implementation summary and actual test evidence for Guide review.",
    ],
    submit: buildSubmit,
    stuck: [
      "This checkpoint is local behaviour; server and database connections come later.",
      "Check that event listeners update the displayed list and invalid input leaves existing records intact.",
    ],
  },
  {
    number: 5,
    where: "Project studio → src/App.jsx and your React component files.",
    steps: [
      "Use your working camp.html prototype as the reference for your React feature.",
      "Break the interface into reusable components and pass values and callbacks through props.",
      "Keep changing data in React state. Connect controlled inputs with value and onChange.",
      "Render records with stable keys and update arrays without mutating the previous state.",
      "Keep the Bootstrap layout usable on phones, and test create, filter and update interactions in the React preview.",
      "Save your contribution, then submit the saved React implementation and test evidence for Guide review.",
    ],
    submit: buildSubmit,
    stuck: [
      "In JSX use className for Bootstrap classes.",
      "Avoid directly changing the DOM or a state array; update state and let React render the view.",
    ],
  },
  {
    number: 6,
    where:
      "Project studio → Express server files and your React feature's API calls.",
    steps: [
      "Find the server entry points and npm scripts in the shared project.",
      "Add real Express GET and POST routes for your feature. Parse JSON requests and validate input on the server.",
      "Return useful success and error responses; keep error handling consistent.",
      "Connect your React feature using fetch through the development /api proxy.",
      "Run the API and frontend, then test successful requests, rejected input, loading states and server failures.",
      "Save the implementation and submit reproducible request/response evidence and your repository for Guide review.",
    ],
    submit: buildSubmit,
    stuck: [
      "A working frontend alone does not prove the Express routes work.",
      "Verify the API process is running and check the request path, HTTP method and JSON body.",
    ],
  },
  {
    number: 7,
    where:
      "Your server's MongoDB data layer, connected to the same React feature.",
    steps: [
      "Continue the API from Level 6 and connect it to MongoDB using a private environment variable.",
      "Replace temporary records with persisted documents and reuse the server's database connection.",
      "Connect create, read, update and delete operations from the UI through Express to MongoDB.",
      "Validate fields and identifiers; handle missing records with clear responses.",
      "Create records, restart the API and verify that the same records remain available. Test invalid and missing identifiers.",
      "Save safe source files and submit actual CRUD and persistence evidence. Keep credentials out of uploads and committed files.",
    ],
    submit: buildSubmit,
    stuck: [
      "Use a private local .env or deployment settings for MONGODB_URI; share variable names only.",
      "If the browser runtime cannot reach MongoDB, download the project and run the database-connected server locally.",
    ],
  },
  {
    number: 8,
    where:
      "Authentication, session middleware and ownership checks on your Express routes.",
    steps: [
      "Add or complete sign-in and session handling for the integrated project.",
      "Hash passwords using a suitable password-hashing library and configure secure session cookies.",
      "Require authentication on protected routes and derive the owner from the server's authenticated session.",
      "Check ownership on reads, updates and deletes; a submitted owner ID must not grant access.",
      "Use two fictional test accounts. Try unauthorized access, forged ownership and expired sessions, then verify legitimate access still works.",
      "Save the secure implementation and submit the test steps and outcomes for Guide review.",
    ],
    submit: buildSubmit,
    stuck: [
      "Hiding a frontend button is not an authorization check.",
      "Test each protected route directly, not just through the visible interface. Never include real passwords or secrets in evidence.",
    ],
  },
  {
    number: 9,
    where: "Your repository, test runner and deployed frontend/API/database.",
    steps: [
      "Bring the team's features together and verify a complete UI → API → database journey.",
      "Add meaningful automated logic/API tests and record their actual output. Include failure cases.",
      "Commit attributable changes and review the team's Git history; explain a merge conflict and how it was resolved.",
      "Build and deploy the React frontend and Express API, with the database and private environment settings configured.",
      "Smoke-test the public application. Document fresh setup, configuration names and a rollback procedure.",
      "Save your contribution and submit repository URL, HTTPS deployment URL, test evidence and a summary for Guide review.",
    ],
    submit: [
      ...buildSubmit,
      "Include an HTTPS deployment URL; this is required from Level 9 onward.",
    ],
    stuck: [
      "A local preview URL is not a deployed application URL.",
      "Check the deployed API address and environment settings if a feature works locally but fails on the public site.",
    ],
  },
  {
    number: 10,
    where:
      "The deployed team application and your individual capstone review with MC/CC.",
    steps: [
      "Open the final level after the preceding crew checkpoints are accepted.",
      "Prepare the working deployed team project, repository, tests and evidence of your own contributions.",
      "Walk your feature from a React/Bootstrap control through Express and MongoDB and back to the UI.",
      "Demonstrate a small live change and investigate a bug with your Guide. Explain the cause and verify the fix.",
      "Demonstrate security, accessibility and a fresh setup. Submit the saved capstone work with repository, deployment and test evidence.",
      "After all ten team checkpoints and your individual outcomes are accepted, CC can publish your certificate. Download it from the final level when issued.",
    ],
    submit: [
      ...buildSubmit,
      "Include the deployed application's HTTPS URL and complete your individual live walkthrough with your Guide.",
    ],
    stuck: [
      "A team demonstration alone does not replace your individual review.",
      "If your crew is complete but certification is pending, check your own earlier outcomes or catch-up work with MC/CC.",
    ],
  },
];

const legacyFocus = [
  "Build secure sign-in, permissions, directory and profile screens using fictional alumni records.",
  "Add administrator-only create/edit flows, validation, duplicate rejection and persistence.",
  "Reproduce the reported fault, find its cause, repair it and retest earlier journeys.",
  "Test full journeys and complete individual Client's Chair UAT, then repair and retest defects.",
  "Deploy the tested release, prepare handover and recovery instructions, and complete demonstrations and individual defences.",
];
export function playerLevelGuide(number, trail = "academy", version) {
  if (trail !== "legacy" && version === "alumni-onboarding-v1" && number >= 3 && number <= 10)
    return {
      number,
      where: "Objectives → assigned checkpoint → Code Lab → shared alumni portal.",
      steps: number === 3 ? [
        "Read your checkpoint, named contribution file and shared COURSE_REQUIREMENTS.md/README.md contracts before coding.",
        "Build your part of registration, verification, approval, sign-in and recovery with your teammates. You choose the CSS and animations.",
        "Save your contribution to the named file. Merge any concurrent team changes without replacing their work.",
        "Run npm test for real HTTP contract tests. Run npm run test:mongo in a disposable local/CI environment; browser tests do not prove MongoDB persistence.",
        "Run npm run build and demonstrate keyboard, mobile and desktop behaviour. Add the security and boundary tests required in your checkpoint.",
        "CC/MC creates and assigns one team repository. Use your own collaborator Git account and submit your learning summary, actual test evidence and your own commit/pull-request link from that repository. Its root URL is automatic. Staff reviews the frozen source and the same requirements shown here.",
        "All 25 core checkpoints and the required individual CC/MC overall-star reviews must pass to clear the level.",
      ] : ["Open Objectives and read your checkpoint, exact API/service contract, assigned files and Git exercise.", "Continue the same shared college portal; preserve all previously completed modules and data.", "All 25 tasks are shared evenly; the five responsibilities rotate between levels.", "The full file tree is visible. Your current files show your name; teammates' files and other-level files are read-only.", "Run npm test, npm run test:mongo in a disposable environment, and npm run build. The protected runner includes released modules up to your current level, never future modules.", "Supply real test results and Git evidence (commit/branch/PR/run links as requested). Saving source is not a Git commit.", "All 25 accepted tasks and individual CC/MC approvals are required before the next level opens."],
      submit: ["Save your own checkpoint contribution and submit learning notes, actual test results and your commit/pull-request URL from the CC/MC-assigned team repository. The repository URL is automatic; tests alone do not submit the task.", "Each player receives overall stars, XP and trophies only after independent CC/MC approval."],
      stuck: ["A runtime startup/database infrastructure problem is unverified testing, not proof that your solution failed.", "Use test assertion errors to find code mistakes; coordinate shared API changes with your teammates."],
    };
  if (
    trail !== "legacy" &&
    ["fullstack-learning-v4", "fullstack-team-v5"].includes(version) &&
    number <= 2
  )
    return {
      number,
      where: `Code Lab → Level ${number} → your private investigation.`,
      steps: [
        "Open the level from the map, then Play or Continue in Code Lab.",
        "Open Info for the short mission brief. Files to analyse identifies your repair file, up to two read-only context files and the test file. Trace input, processing and output; no faulty line is highlighted.",
        "New starters use one focused fault in Level 1 and two related faults in Level 2. Existing drafts stay as they are. If offered in Info, Use a lighter starter retains your draft before changing your assigned file; you can reopen the earlier draft there.",
        number === 1
          ? "Repair actual HTML, CSS, Bootstrap and browser JavaScript. Backend work uses Express routes, middleware and JSON responses; startup is supplied."
          : "Repair React components with JSX, props, state, forms, lists and effects. Node.js tasks introduce modules, asynchronous work, files and configuration.",
        "Follow your unique objective and Required output. Run app starts the private project; use the scenario controls to observe the result.",
        "Test runtime and Check solution apply the same behaviour, boundary and project-integrity rules to the selected draft. After passing, explain your repair in 30–2000 characters and submit; running checks alone does not submit it.",
        version === "fullstack-team-v5"
          ? "Complete all your assigned tasks, changing role across the curriculum. Each level has 25 distinct team tasks. Objectives shows your current team's actual assignment split and any completed contributions retained from former teammates. CC/MC awards one overall grade across all your tasks in the level. Submit task publishes only your verified assigned file into the team build; saves and resets stay private."
          : "Complete five personal tasks; responsibility rotates after every two tasks across both levels.",
        ...(version === "fullstack-team-v5"
          ? [
              "CC/MC reviews your code and learning explanation, then assigns one overall grade: 1 star for essentials, 2 for clear tested work, or 3 for thorough work and understanding. Each completed task contributes that grade to the team's 75 possible points. Team bands are 1–25 points for 1 star, 26–50 for 2, and 51–75 for 3. Objectives → Team results & review shows the full calculation, including retained work and verified retry improvements. Individual XP and trophies use your own approved grade.",
              "Choose Team build to inspect the published project and run its frontend and terminal on this device. Refresh build retrieves new contributions; Run again updates the output. Fullscreen expands either output without resetting it; Escape returns.",
            ]
          : []),
        "Database exercises use schema validation and disposable memory by default. They do not certify a live MongoDB connection.",
      ],
      submit: [
        "Pass the full checks and explain your repair in 30–2000 characters.",
        "The crew clears a level after all required tasks and individual CC/MC level reviews are accepted. Rewards remain once per level.",
      ],
      stuck: [
        "Ask your own avatar for a small clue.",
        "Drafts stay on this device. Restore defaults resets only your unfinished task.",
        "Completed work stays protected; retries use separate attempts.",
      ],
    };
  if (
    trail !== "legacy" &&
    ["fullstack-foundations-v2", "fullstack-individual-v3"].includes(version) &&
    number <= 2
  )
    return {
      number,
      where: `Code Lab → Level ${number} investigation → your individual full-stack project.`,
      steps: [
        "Open this level from the map, then choose Open Code Lab and Play or Continue.",
        "Each active player has five separate tasks. Open Task 1; later tasks unlock consecutively after acceptance.",
        "Read your responsibility and expected behaviour. Inspect the HTML, CSS, Bootstrap, browser JavaScript, Node/Express and MongoDB schema files. Missing statements have no markers.",
        "Type your repairs. Run the structural checks and optionally open the isolated Node runner to exercise the API and schema. Its default database is disposable memory, not your college database.",
        "Explain your investigation in at least 30 characters and complete the task. Your next task opens automatically.",
        "Responsibilities rotate after every two tasks across both levels. Level 1 Task 5 and Level 2 Task 1 complete the same responsibility pair.",
        "Finish all five tasks. The next level and helicopter part unlock when the crew's required tasks are accepted. Rewards are paid once per level, not per task.",
      ],
      submit: [
        "Repair and save your individually assigned files, pass the structural checks and explain your change.",
        "Complete all five personal tasks. Existing retries retain their reduced XP and small trophy-improvement bonus.",
      ],
      stuck: [
        "Use the project file tree and expected behaviour to trace failures; tests do not reveal missing positions.",
        "Keep the supplied architecture and test contracts. Copy/paste and code dragging are blocked in assessed editors.",
        "Progress autosaves after a short pause and stays recoverable on this device. A conflicting revision is retained for inspection instead of silently overwritten.",
      ],
    };
  if (trail !== "legacy")
    return academyPlayerGuides.find((guide) => guide.number === number) || null;
  const focus = legacyFocus[number - 1];
  return focus
    ? {
        number,
        where:
          "Your released sprint's work board and the existing team project.",
        steps: [
          "Wait for CC to release this sprint and your Guide to complete kickoff, then open your assigned work from the level.",
          focus,
          "Read the acceptance checks and dependencies for your task. Save your own implementation and evidence.",
          "Submit the task for review, read any feedback and complete requested rework.",
          "Help the crew complete its core tasks and client acceptance checks. CC approves the sprint to recover its helicopter assembly.",
          number < 5
            ? "Continue to the next consecutive level once CC releases it."
            : "Review your completed project and fitted helicopter assemblies with your Guide.",
        ],
        submit: [
          "Submit the evidence requested on your assigned sprint task.",
          "Prepare the level's client acceptance checks and individual demonstration with your Guide.",
        ],
        stuck: [
          "A submitted task is not yet an accepted team level.",
          "Ask your Guide about blocked dependencies or unreleased work; completing the guide does not unlock a sprint.",
        ],
      }
    : null;
}
