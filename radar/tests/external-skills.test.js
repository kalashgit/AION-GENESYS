// Externally imported skills (separate from the 16 Oracle Lab skills): pinned to an upstream commit, hash-verified offline, and
// stripped of any tool pre-approval (an imported skill grants no network or tool authority; AGENTS.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const blob = data => createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${data.length}\0`), data])).digest('hex');
const skill = JSON.parse(readFileSync(`${root}.claude/skills/langfuse/UPSTREAM.json`, 'utf8'));

test('the Langfuse skill is pinned to a commit with the licence, and every installed file matches its recorded hash', () => {
  assert.equal(skill.source, 'https://github.com/langfuse/skills');
  assert.match(skill.commit, /^[0-9a-f]{40}$/);
  assert.match(skill.licence, /^MIT/);
  assert.ok(skill.files.length >= 10);
  for (const file of skill.files) {
    const data = readFileSync(`${root}.claude/skills/langfuse/${file.path}`);
    assert.equal(blob(data), file.installedGitBlobSha1, `${file.path} changed since it was imported`);
    assert.equal(file.modified, file.installedGitBlobSha1 !== file.upstreamGitBlobSha1, file.path);
  }
  assert.deepEqual(skill.files.filter(file => file.modified).map(file => file.path), ['SKILL.md'], 'the only local change is the documented one');
});

test('the installed skill carries no tool pre-approval and states its keys policy; the 16 Lab skills are untouched', () => {
  const text = readFileSync(`${root}.claude/skills/langfuse/SKILL.md`, 'utf8');
  const frontmatter = text.split('---')[1];
  assert.match(frontmatter, /^name: langfuse$/m);
  assert.doesNotMatch(frontmatter, /allowed-tools/);
  assert.match(text, /Do not ask them to paste keys into chat/);
  assert.match(skill.modifications[0], /allowed-tools/);
  const lab = readdirSync(`${root}.agents/skills`).filter(name => !name.startsWith('.'));
  assert.equal(lab.length, 16);
  assert.ok(!lab.includes('langfuse'));
});
