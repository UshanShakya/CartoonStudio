import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../dashboard/src/generation.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.ESNext, target:ts.ScriptTarget.ES2022}}).outputText;
const {buildGenerationPrompt, buildSocialPrompt} = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);

test('prompt combines selected animation, writing and Kokoro voice', () => {
  const text = buildGenerationPrompt({slug:'pirate',title:'Pirate',notes:'An accurate story'}, {style:'stick-figure',insert:'map-route',writing:'both',helper:'ig-human',voice:'kokoro',hook:'integrated',captions:true,resolution:'1080 × 1920'});
  for (const expected of ['stick-figure','map-route','ig-reel','ig-caption','ig-human','am_michael','animated on-screen captions','An accurate story']) assert.ok(text.includes(expected), expected);
  assert.match(text, /Do not prepend a separate teaser or replay/);
});

test('prompt honors no narration, no captions and no writing helpers', () => {
  const text = buildGenerationPrompt({slug:'silent',title:'Silent',notes:''}, {style:'graph',insert:'',writing:'none',helper:'',voice:'none',hook:'teaser',captions:false,resolution:'1080 × 1920'});
  assert.ok(text.includes('Do not add narration.'));
  assert.ok(text.includes('Do not add on-screen captions'));
  assert.ok(!text.includes('ig-reel'));
  assert.ok(!text.includes('ig-caption'));
  assert.match(text, /separate teaser hook/);
});

test('social prompt contains context and requests a reviewable suggestion only', () => {
  const text = buildSocialPrompt({slug:'pirate', title:'Pirate', notes:'', script:'A verified script.', hook:'Existing hook', caption:'old', hashtags:'#old'});
  for (const part of ['A verified script.', 'Existing hook', 'caption and hashtags', 'Do not change any files']) assert.ok(text.includes(part), part);
});
