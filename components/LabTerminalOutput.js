"use client";
import {cleanRuntimeLog} from '@/lib/foundation-runtime-status.js';
export function terminalTone(line){return /(?:✖|not ok\b|\berror\b|\bfail(?:ed|ure)?\b|exception|exited [1-9])/i.test(line)&&!/(?:0 fail|fail(?:ed)?:? 0)/i.test(line)?'error':/(?:warn|skip|timeout)/i.test(line)?'warning':/(?:✔|✓|^ok \d|\bpass(?:ed)?\b|exited 0)/i.test(line)?'success':'normal';}
export default function LabTerminalOutput({text}){return <pre className="lab-terminal-output" tabIndex={0} aria-label="Process output">{cleanRuntimeLog(text||'No process started. Choose Run app or Test runtime.').split('\n').map((line,i)=><span className={`lab-terminal-line is-${terminalTone(line)}`} key={i}>{line}{'\n'}</span>)}</pre>;}
