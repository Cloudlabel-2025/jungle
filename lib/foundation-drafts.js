// Local working copies. Submitted evidence stays on the server for staff review.
let database;
const pending = new Map();
const discarded = new Set();
const isDiscarded = key => {
  if (discarded.has(key)) return true;
  try { return Boolean(localStorage.getItem(key + ":discarded")); } catch { return false; }
};
export const draftIdentity = ({ scope, playerId, version, workId }) =>
  JSON.stringify([scope, playerId, version, workId]);
function open() {
  if (!database)
    database = new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(Error("IndexedDB unavailable"));
        return;
      }
      const request = indexedDB.open("vow-code-drafts", 1);
      let blocked=false;
      request.onblocked=()=>{blocked=true;reject(Error('Local database is blocked by another tab'));};
      request.onupgradeneeded = () =>
        request.result.createObjectStore("drafts");
      request.onsuccess = () => {
        const db = request.result;
        if(blocked){db.close();return;}
        db.onversionchange = () => {
          db.close();
          database = undefined;
        };
        resolve(db);
      };
      request.onerror = () => {
        database = undefined;
        reject(request.error);
      };
    }).catch((error) => {
      database = undefined;
      throw error;
    });
  return database;
}
async function transaction(key, value, write) {
  let db;
  try {
    db = await open();
  } catch {
    if (write) {
      localStorage.setItem(key, JSON.stringify(value));
      return;
    }
    return JSON.parse(localStorage.getItem(key) || "null");
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction("drafts", write ? "readwrite" : "readonly"),
      store = tx.objectStore("drafts");
    const request = write ? store.put(value, key) : store.get(key);
    tx.oncomplete = () => {if(write){try{localStorage.removeItem(key);}catch{}}resolve(write ? undefined : request.result || null);};
    tx.onerror = tx.onabort = () =>
      reject(tx.error || Error("Local save failed"));
  });
}
export function writeFoundationDraft(key, value) {
  if(isDiscarded(key)) return Promise.resolve();
  const job = (pending.get(key) || Promise.resolve())
    .catch(() => {})
    .then(() => isDiscarded(key) ? undefined : transaction(key, {...value,savedAt:Date.now()}, true));
  pending.set(key, job);
  job
    .finally(() => {
      if (pending.get(key) === job) pending.delete(key);
    })
    .catch(() => {});
  return job;
}
export async function readFoundationDraft(key) {
  if(isDiscarded(key)) return null;
  await pending.get(key);
  if(isDiscarded(key)) return null;
  let fallback;
  try{fallback=JSON.parse(localStorage.getItem(key)||'null');}catch{}
  const stored=await transaction(key, undefined, false);
  if(isDiscarded(key)) return null;
  return (fallback?.savedAt||0)>(stored?.savedAt||0)?fallback:stored;
}
export async function discardFoundationDraft(key) {
  for(const suffix of ["",":retained",":before-guided"]) {
    const target=key+suffix;
    discarded.add(target);
    try {localStorage.setItem(target+":discarded","true");}catch{}
    await pending.get(target)?.catch(()=>{});
    try {localStorage.removeItem(target);}catch{}
    let db;try{db=await open();}catch{continue;}
    await new Promise((resolve,reject)=>{
      const tx=db.transaction("drafts","readwrite");tx.objectStore("drafts").delete(target);
      tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error||Error("Could not clear this retry draft."));
    });
  }
}
