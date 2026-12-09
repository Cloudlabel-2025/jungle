// Public teaching copy only: no solutions, repair statements or missing offsets.
import { isLearningFoundation } from "./academy-foundation.js";
import { taskRequirementDetails } from "./academy-task-requirements.js";
const guide = (requirements, clues, observe) => ({
  requirements,
  clues,
  observe,
});
export const academyTaskGuides = {
  "1:semantic-camp": guide(
    [
      "Show a semantic camp screen with a heading and a required crew-name control. The input identifier is crew-name; its submitted field name is crewName (case-sensitive).",
      "Connect the visible label to that control and announce the result politely.",
    ],
    [
      "Can a keyboard user tell which control the crew-name label describes?",
      "A visible label and a required control have different jobs; check both relationships.",
      "Trace the label, its target identifier and the result announcement as three separate promises.",
    ],
    "Open the assigned screen. Focus the crew-name control and inspect its label, required state and status output.",
  ),
  "1:camp-layout": guide(
    [
      "Supply cards must adapt to the available width with readable spacing.",
      "Keyboard focus must remain visible on the action button.",
    ],
    [
      "What happens to the supplies when the preview becomes narrower?",
      "Look for the relationship between the grid's column sizing and its gaps.",
      "Check responsive layout and keyboard focus separately; a mouse click cannot verify the focus treatment.",
    ],
    "Resize the assigned screen, then use Tab to focus its button.",
  ),
  "1:bootstrap-cards": guide(
    [
      "Show Tent and Water as two consistent Bootstrap cards.",
      "Cards should stack on small screens and share a row at the medium breakpoint, with spacing between them.",
    ],
    [
      "Are Tent and Water following the same card structure?",
      "Bootstrap assigns different jobs to the row, responsive columns and card body.",
      "Trace each card from the shared row through its column to its content; compare narrow and medium widths.",
    ],
    "Open the supply-card screen and compare a phone-width preview with a wider one.",
  ),
  "1:browser-events": guide(
    [
      "Submitting the arrival form must keep the player on the current page.",
      "Trim the crew name and display a welcome or an empty-name message.",
    ],
    [
      "Does the arrival form update the message or navigate away?",
      "Follow the submitted event and the value read from the name control.",
      "Check navigation prevention, whitespace handling and the output update as separate stages.",
    ],
    "Try an arrival name with surrounding spaces, then try an empty name.",
  ),
  "1:safe-text": guide(
    [
      "Escape characters that could turn an untrusted record name into markup.",
      "Preserve ordinary readable name text in the returned value.",
    ],
    [
      "Could a record name be interpreted as part of an HTML element?",
      "Consider ampersands, angle brackets and both types of quotation marks.",
      "Trace how one dangerous character becomes displayable text without changing the rest of the name.",
    ],
    "Run the supplied name scenario and inspect the escaped result, then run the runtime tests.",
  ),
  "1:express-params": guide(
    [
      "Handle the supplied GET request containing a named case identifier.",
      "Return the identifier from the route as JSON.",
    ],
    [
      "The case identifier travels in the URL path. Where does this route receive it?",
      "Path parameters, query parameters and JSON bodies are different request inputs.",
      "Match the route's named path segment to the value placed in the JSON response.",
    ],
    "Try the case request shown in Scenario input and compare its identifier with the JSON response.",
  ),
  "1:express-json": guide(
    [
      "Read and trim the supplied record title from the JSON request body.",
      "Return the created record's title with the supplied creation status.",
    ],
    [
      "A creation request carries data as well as a destination. Is the response using that data?",
      "Trace the JSON body through the POST handler into the creation response.",
      "Check the response status and response body independently; a successful-looking message may still use the wrong HTTP outcome.",
    ],
    "Send the supplied POST scenario and compare both its status and returned title.",
  ),
  "1:express-middleware": guide(
    [
      "Reject requests that do not supply an owner header.",
      "Allow a request with an owner to reach the protected route.",
    ],
    [
      "What prevents an unidentified visitor from reaching the protected handler?",
      "Middleware must either finish an invalid request or pass a valid request onward.",
      "Trace both branches of the owner check and check whether either request is left waiting.",
    ],
    "Try the protected request without an owner, then inspect the runtime middleware checks.",
  ),
  "1:express-query": guide(
    [
      "Read the search value from the supplied Express query string.",
      "Return only the records matching that search, ignoring letter case.",
    ],
    [
      "Is the search value in the path, the body or the query string?",
      "Follow the query value into the record-selection step.",
      "Compare a matching record with a non-matching record before checking the JSON response.",
    ],
    "Try the supplied search request and compare the returned records with the search term.",
  ),
  "1:express-errors": guide(
    [
      "Forward the simulated route failure into Express error handling.",
      "Finish with the supplied failure status and a safe JSON error message.",
    ],
    [
      "A route can fail without producing a response. Where should this failure go?",
      "An Express error handler has a different signature from ordinary middleware.",
      "Follow the error from the failing route to the error handler, then inspect its status and safe message.",
    ],
    "Run the failing case request and inspect its error response instead of expecting a success screen.",
  ),
  "1:created-response": guide(
    [
      "Build a creation receipt for the newly created resource.",
      "Include the creation status and a location identifying that resource.",
    ],
    [
      "How will a client find the record it just created?",
      "The response needs both an HTTP outcome and a resource address.",
      "Follow the new record's identifier into the receipt and compare every field with Required result.",
    ],
    "Run the creation-receipt scenario and inspect its status, location and record data.",
  ),
  "1:media-type": guide(
    [
      "Recognize a JSON content type even when it contains a charset parameter.",
      "Distinguish JSON requests from unsupported media types.",
    ],
    [
      "Does adding a charset change what kind of document was sent?",
      "A content-type value can include parameters after its main media type.",
      "Separate the media-type decision from optional parameters before deciding whether the request is supported.",
    ],
    "Compare the supplied content type with a JSON value containing a charset.",
  ),
  "1:owner-header": guide(
    [
      "Accept one unambiguous owner identity in the supplied header input.",
      "Reject missing identities and multi-value owner headers.",
    ],
    [
      "Could this header identify more than one owner?",
      "A missing value and a collection of values both need an explicit decision.",
      "Trace the single-identity case separately from empty and ambiguous header inputs.",
    ],
    "Try the owner-header scenario and compare missing, single and multi-value inputs.",
  ),
  "1:method-contract": guide(
    [
      "Identify methods the endpoint supports.",
      "For an unsupported method, return the required outcome and an Allow header listing supported methods.",
    ],
    [
      "What useful information should a client receive after using the wrong method?",
      "The rejected outcome and the list of permitted methods are separate response details.",
      "Compare the request method with the endpoint's contract before building the response headers.",
    ],
    "Try the unsupported-method scenario and inspect both its outcome and allowed methods.",
  ),
  "1:error-envelope": guide(
    [
      "Represent the validation failure with a stable machine-readable error code.",
      "Keep field-level details associated with their matching field names.",
    ],
    [
      "Can the client tell which field caused this error?",
      "A readable message alone may not provide a stable contract for the client.",
      "Trace the error code and field details into separate parts of the same response envelope.",
    ],
    "Run the validation-error scenario and inspect its code and field details.",
  ),
  "1:owner-filter": guide(
    [
      "Return only records belonging to the requesting owner.",
      "Leave the original stored rows unchanged while selecting visible records.",
    ],
    [
      "Should two owners looking at the same storage see identical rows?",
      "Selection should narrow the result without editing the stored collection.",
      "Compare record ownership with the requesting identity, then inspect whether the original rows were mutated.",
    ],
    "Try the mixed-owner scenario and confirm that foreign rows remain stored but are not returned.",
  ),
  "1:insert-snapshot": guide(
    [
      "Store an independent copy of the submitted object.",
      "Later edits to the original form object must not change the stored snapshot.",
    ],
    [
      "Are the form and the saved record still pointing at the same object?",
      "Think about what happens to storage when a nested form value changes later.",
      "Compare copying a reference with creating an independent snapshot, including nested values.",
    ],
    "Run the snapshot scenario, then use runtime tests to check independence from later edits.",
  ),
  "1:schema-defaults": guide(
    [
      "Fill fields that are absent using their schema defaults.",
      "Preserve an explicitly supplied false value.",
    ],
    [
      "Does false mean the field was not supplied?",
      "A default should respond to absence, not replace every falsy value.",
      "Compare missing, undefined and explicitly false inputs before applying the field's default.",
    ],
    "Compare the supplied scenario with a record that deliberately sets a field to false.",
  ),
  "1:projection": guide(
    [
      "Return the record's public fields in the required shape.",
      "Keep private storage metadata out of the public result.",
    ],
    [
      "Does every field in a stored record belong in a public response?",
      "Select public information deliberately rather than forwarding the whole stored object.",
      "Compare the expected result's fields with storage metadata and check that the original record stays intact.",
    ],
    "Try the public-record scenario and inspect which fields leave the storage layer.",
  ),
  "1:schema-types": guide(
    [
      "Require a title and reject quantities below one in the Mongoose schema.",
      "Report invalid input as invalid; the supplied zero-quantity example must fail validation.",
    ],
    [
      "A form can send a value that the document schema should refuse. Where is that boundary enforced?",
      "Check required text and the numeric minimum as independent constraints.",
      "Follow the input into a model instance and inspect the document-validation outcome rather than assuming construction proves validity.",
    ],
    "Run the zero-quantity example, then compare it with a valid titled document.",
  ),
  "1:request-encoding": guide(
    [
      "Encode the form values in the API's expected JSON shape.",
      "Send numeric quantities as numbers rather than form-control strings.",
    ],
    [
      "A quantity can look numeric on screen while still being a string. What crosses the request boundary?",
      "Trace the raw form value before inspecting the encoded JSON.",
      "Check conversion and encoding separately, then compare the decoded request with the API's expected types.",
    ],
    "Run the form-encoding scenario and inspect the types inside its request body.",
  ),
  "1:response-contract": guide(
    [
      "Check the response payload's required structure as well as its HTTP success flag.",
      "Reject a successful-looking response whose data has the wrong shape.",
    ],
    [
      "Does an HTTP success guarantee that the payload is usable?",
      "Compare the response's outer status with the structure of the data inside it.",
      "Trace the required field checks before accepting the response as a valid application result.",
    ],
    "Try the malformed-success scenario and compare it with a correctly shaped payload.",
  ),
  "1:retry-policy": guide(
    [
      "Retry only the safe read operations described by this task.",
      "Do not automatically repeat an uncertain write and create duplicate changes.",
    ],
    [
      "If a response was lost, can you know whether a write already happened?",
      "Read operations and state-changing operations have different retry risks.",
      "Compare the method and retry conditions before deciding whether another attempt is safe.",
    ],
    "Compare read and write scenarios with an uncertain network outcome.",
  ),
  "1:search-order": guide(
    [
      "Keep the result associated with the most recent search request.",
      "An older response arriving late must not replace the latest result.",
    ],
    [
      "Which search does the screen belong to when replies arrive in a different order?",
      "The newest arrival is not necessarily the newest request.",
      "Compare each response's request identity with the currently active search before accepting it.",
    ],
    "Try the out-of-order search scenario and identify which result should remain visible.",
  ),
  "1:owner-propagation": guide(
    [
      "Attach the current owner's identity to the outgoing request headers.",
      "Preserve the original shared headers object.",
    ],
    [
      "Could one request accidentally leave its owner identity on the next request?",
      "A new request needs its own header collection rather than changing shared state.",
      "Trace where the current owner is attached and compare the original headers before and after the operation.",
    ],
    "Run the owner-propagation scenario and inspect both outgoing and original headers.",
  ),
  "2:react-props": guide(
    [
      "Render the supplied title and quantity through a React camp component's props.",
      "The default card should show Tent and 2 available.",
    ],
    [
      "Is this card displaying the record it received, or a value fixed elsewhere?",
      "Trace each visible piece of text back to the component's incoming props.",
      "Compare the heading and availability text independently, including the default record.",
    ],
    "Run the React screen and inspect the card's heading and availability text.",
  ),
  "2:react-state": guide(
    [
      "Start the supply counter at zero and update it from button clicks.",
      "Two clicks should show Supplies: 2 using updates based on the previous state.",
    ],
    [
      "Does a second click build on the first result?",
      "React can group state updates; consider when the next count is calculated.",
      "Trace the click handler from the previous state to the next value and then into the button label.",
    ],
    "Run the React screen and click the supply button twice.",
  ),
  "2:react-form": guide(
    [
      "Keep the crew-name input controlled by React state.",
      "Typing Rescue should update both the input and a separate output element; keep the Crew label text fixed.",
    ],
    [
      "Do the editable field and the displayed name have the same source of truth?",
      "Trace the change event into state, then trace state back into the input and output.",
      "Inspect both directions of the controlled-input loop; updating only the message leaves the field disconnected.",
    ],
    "Replace Crew with Rescue in the React input and watch the output.",
  ),
  "2:react-list": guide(
    [
      "Render Asha and Dev from the supplied crew records.",
      "Give each rendered row a stable key derived from that record's identifier.",
    ],
    [
      "How does React recognize the same crew member when the list changes?",
      "Visible names and stable row identities serve different purposes.",
      "Trace each record through the list rendering step and check the identity attached to its rendered row.",
    ],
    "Run the React crew screen and inspect its rendered members and list structure.",
  ),
  "2:react-conditional": guide(
    [
      "Determine whether the component's supply list is empty.",
      "Show the No supplies yet status for an empty list, with the populated-list branch preserved.",
    ],
    [
      "An empty list still needs to tell the player what happened. Which branch should render?",
      "The display decision should follow component data rather than a fixed message.",
      "Compare the empty and populated branches, then check that the empty message is announced as status.",
    ],
    "Run the empty React camp screen and inspect its status message.",
  ),
  "2:node-file": guide(
    [
      "Read the supplied local configuration using the asynchronous Node file API.",
      "Decode its JSON and return the configured limit; the initial fixture contains 25, but test fixtures can also contain 0 or 57.",
    ],
    [
      "Is the configuration ready to use immediately, or is the file read still pending?",
      "A path resolved from this module must reach the supplied fixture before its contents can be decoded.",
      "Trace module-relative location, asynchronous text reading and JSON decoding as separate stages.",
    ],
    "Try the configuration scenario and run its Node runtime test.",
  ),
  "2:node-environment": guide(
    [
      "Read the practice port from the supplied input or environment, with a default of 3000.",
      "Accept only whole-number ports from 1024 to 65535; invalid values must use the default.",
    ],
    [
      "An environment setting arrives as text. When does it become a usable port?",
      "Conversion alone does not prove that a value is a permitted integer port.",
      "Follow the source selection, numeric validation and fallback outcome independently.",
    ],
    "Compare the out-of-range port example with a valid port and a missing setting.",
  ),
  "2:node-modules": guide(
    [
      "Use the supplied normalize export from the neighbouring Node utility module.",
      "Return the normalized value as the result's title; surrounding spaces should disappear.",
    ],
    [
      "Is this module using the utility that the project already provides?",
      "Check how a named export is reached from the current module's location.",
      "Trace the imported function through the transformation and into the returned title field.",
    ],
    "Try a title with surrounding spaces and inspect the returned title.",
  ),
  "2:node-async": guide(
    [
      "Wait for every asynchronous job before returning results.",
      "Keep results in their original job order, regardless of completion order.",
    ],
    [
      "Does finishing first mean a job should appear first in the result?",
      "Think about collecting pending jobs separately from waiting for their values.",
      "Compare input order with completion order and inspect when the combined result becomes available.",
    ],
    "Run the asynchronous-job scenario and compare returned order with the job list.",
  ),
  "2:node-events": guide(
    [
      "Listen for the supplied lifecycle completion event.",
      "Handle completion once even if the event is emitted again.",
    ],
    [
      "Can the same lifecycle event arrive more than once?",
      "The listener's lifetime matters as much as the event name.",
      "Follow listener registration, the first event and a repeated event before inspecting the completion count.",
    ],
    "Run the lifecycle scenario and inspect how many completions are recorded.",
  ),
  "2:query-pagination": guide(
    [
      "Parse pagination values from the supplied URL query input.",
      "Apply the task's lower and upper bounds before returning page and size values.",
    ],
    [
      "Can a caller bypass the screen and request an invalid page size?",
      "Query values need conversion and limits at the API boundary.",
      "Compare missing, too-small and too-large values before constructing the final pagination result.",
    ],
    "Try the bounded-query example and compare it with extreme pagination values.",
  ),
  "2:not-found": guide(
    [
      "Return the same missing-record response for absent records and another owner's records.",
      "Return the owned record only when both existence and ownership checks succeed.",
    ],
    [
      "Could a response reveal that somebody else's private record exists?",
      "An absent record and an inaccessible record should look the same to the caller.",
      "Trace existence and ownership before deciding which response is safe to expose.",
    ],
    "Compare an owned record, a foreign record and a missing record.",
  ),
  "2:no-content": guide(
    [
      "Represent a successful deletion with the task's 204 response.",
      "A no-content response must not include a response body.",
    ],
    [
      "What should the client receive when the status explicitly promises no content?",
      "A success message can still contradict a no-content response contract.",
      "Inspect the status and body together, including whether a body is present at all.",
    ],
    "Run the deletion-response scenario and inspect its status and absent body.",
  ),
  "2:cache-control": guide(
    [
      "Mark owner-specific responses as private.",
      "Prevent storage of those private responses in a cache.",
    ],
    [
      "Could the next visitor receive a cached response belonging to someone else?",
      "Who may cache a response and whether it may be stored are distinct decisions.",
      "Compare the cache directives with the privacy of the data before constructing the headers.",
    ],
    "Try the private-response scenario and inspect its cache-control header.",
  ),
  "2:retry-after": guide(
    [
      "Explain rate limiting with the required retry-delay response.",
      "Round the delay upward and never return a negative waiting time.",
    ],
    [
      "Would rounding down tell a player to retry before the wait is over?",
      "Check the delay's units and what happens after the retry time has already passed.",
      "Trace the remaining duration through upward rounding and the one-second minimum.",
    ],
    "Compare the supplied rate-limit scenario with an already-expired delay.",
  ),
  "2:compound-unique": guide(
    [
      "Build uniqueness from both the owner and the normalized label.",
      "Equivalent labels for one owner should match; the same label under another owner should remain distinct.",
    ],
    [
      "Should two different owners be forbidden from using the same label?",
      "Normalization and ownership both affect the identity of this record.",
      "Compare same-owner spelling variations with a different owner's identical label before forming the uniqueness key.",
    ],
    "Try the uniqueness scenario and compare owner changes with label formatting changes.",
  ),
  "2:timestamp-history": guide(
    [
      "Keep a record's original creation timestamp when it is updated.",
      "Refresh only its update timestamp to the supplied current time.",
    ],
    [
      "Does editing a record mean it was created again?",
      "Creation history and most-recent modification answer different questions.",
      "Compare the original timestamps with the update result and identify which value must remain unchanged.",
    ],
    "Run the timestamp scenario and compare the creation and update fields.",
  ),
  "2:connection-uri": guide(
    [
      "Accept only explicit MongoDB connection schemes for the practice connection.",
      "Reject missing or unsupported connection addresses without silently inventing one.",
    ],
    [
      "Can an arbitrary web address serve as a database connection?",
      "Check the connection scheme before treating the rest of the value as a MongoDB address.",
      "Compare the accepted MongoDB schemes with missing and unrelated address types. Keep real credentials out of the exercise.",
    ],
    "Try the connection-address scenario; use only disposable practice data for any live exercise.",
  ),
  "2:storage-update": guide(
    [
      "Update only the record matching the task's identity and ownership rules.",
      "Preserve unrelated stored rows and their values.",
    ],
    [
      "Can changing one record accidentally rewrite the whole collection?",
      "Find the matching row before considering the fields to change.",
      "Compare the targeted record with foreign and unrelated rows, then inspect which stored values were replaced.",
    ],
    "Run the storage-update scenario and compare changed and untouched records.",
  ),
  "2:aggregate-stock": guide(
    [
      "Include only active stock records belonging to the requesting owner.",
      "Sum their quantities without including foreign or inactive rows.",
    ],
    [
      "Which rows are actually allowed to contribute to this owner's total?",
      "Selection needs to happen before aggregation, with both ownership and active status considered.",
      "Trace one included row and one excluded row through the calculation before checking the final quantity.",
    ],
    "Try the mixed-stock scenario and account for each row included in the total.",
  ),
  "2:react-effect": guide(
    [
      "Load the component's data after it mounts.",
      "Prevent the pending work from updating the component after it unmounts.",
    ],
    [
      "What happens if the player leaves before loading finishes?",
      "An effect begins work, but its cleanup must account for work that is still pending.",
      "Trace the load from mounting through cleanup to its eventual resolution, and check whether it can still update state.",
    ],
    "Run the React loading screen and use runtime tests to exercise unmount cleanup.",
  ),
  "2:react-api": guide(
    [
      "Fetch JSON from the supplied Express endpoint and render its message.",
      "Show loading and failure states, and handle cancellation when the component leaves.",
    ],
    [
      "Can you distinguish waiting, success and failure on this screen?",
      "Follow the request from the effect through response validation and JSON decoding.",
      "Check what clears loading on each outcome, and what prevents an abandoned request from changing the screen.",
    ],
    "Run the React-to-Express screen and inspect its loading and returned-message states.",
  ),
  "2:react-recovery": guide(
    [
      "After the simulated save fails, display Offline and make the action button usable again.",
      "Clear the loading state on failure so the action can be retried.",
    ],
    [
      "After a request fails, can the player use the action button again?",
      "Failure handling must update the pending state as well as the error message.",
      "Trace the rejection path and compare the loading state, button availability and visible feedback afterward.",
    ],
    "Run the React action, trigger its failed save and inspect the error label and button availability.",
  ),
  "2:react-context": guide(
    [
      "Read the current owner from the supplied React Context.",
      "Display that identity without replacing it with global state; the default owner is crew-a.",
    ],
    [
      "Where did this component's owner identity come from?",
      "A Context can supply a current value or a default; a separate global value can drift away from it.",
      "Trace the Context value into the consuming component and compare the rendered identity.",
    ],
    "Run the owner-context screen and inspect the identity read from Context.",
  ),
  "2:react-reducer": guide(
    [
      "Keep request state transitions in the supplied React reducer.",
      "The save action should move the interface from ready to saved predictably.",
    ],
    [
      "Does the same action always produce the same next request state?",
      "Separate the event being dispatched from the state transition performed by the reducer.",
      "Trace the starting state, dispatched action and returned next state before checking the rendered status.",
    ],
    "Run the reducer screen, choose Save and inspect the transition to the saved state.",
  ),
};

for (const [key, taskGuide] of Object.entries(academyTaskGuides)) {
  taskGuide.requirements.push(...(taskRequirementDetails[key.slice(key.indexOf(":") + 1)] || []));
}

export function taskGuidanceFor(work) {
  if (!isLearningFoundation(work.assignmentVersion)) return undefined;
  const id = work.puzzle?.assignmentId || work.assignmentId;
  return academyTaskGuides[`${work.level}:${id}`];
}
