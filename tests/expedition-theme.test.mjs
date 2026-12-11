import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import postcss from 'postcss';
const source=readFileSync('app/expedition-theme.css','utf8');
const css=postcss.parse(source);
const tokens={};
css.walkRules(rule=>{if(rule.selector==='body.jungle-world'&&rule.parent.type==='root')rule.walkDecls(d=>tokens[d.prop]=d.value);});
function luminance(hex){const rgb=hex.slice(1).match(/../g).map(c=>parseInt(c,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
test('shared expedition reading and action colours have accessible text contrast',()=>{
 for(const bg of ['--exp-canvas','--exp-surface','--exp-surface-deep','--exp-surface-raised']){
  for(const fg of ['--exp-text','--exp-muted','--exp-heading'])assert.ok(contrast(tokens[bg],tokens[fg])>=4.5,`${fg} on ${bg}`);
 }
 assert.ok(contrast('#23341c',tokens['--exp-leaf'])>=4.5);
 assert.ok(contrast(tokens['--exp-lagoon'],tokens['--exp-surface'])>=3);
});
test('working headers preserve the immersive map and Code Lab keeps jungle chrome with a readable neutral editor',()=>{
 const layout=readFileSync('app/layout.js','utf8');
 assert.ok(layout.indexOf('./expedition-theme.css')>layout.indexOf('./code-lab-theme.css'));
 assert.match(source,/not\(\.sky-map-mode\)/);
 assert.match(source,/--lab-bg:var\(--exp-surface-deep\)/);
 const editor=readFileSync('components/TeamCodeEditor.js','utf8');
 const editorTheme=editor.slice(editor.indexOf('const theme = EditorView.theme'));
 const editorBackground=editorTheme.match(/backgroundColor:\s*"(#[\da-f]{6})"/i)?.[1];
 const editorText=editorTheme.match(/\n\s*color:\s*"(#[\da-f]{6})"/i)?.[1];
 assert.equal(editorBackground,'#1e1e1e','the code canvas uses the requested VS Code-style neutral background');
 assert.ok(contrast(editorBackground,editorText)>=4.5,'code remains readable on the neutral canvas');
 assert.match(editor,/var\(--exp-surface-raised/);
 assert.match(editor,/var\(--exp-text/);
 assert.match(source,/background-attachment:scroll/);
});
