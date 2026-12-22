// npm run deploy ["commit message"]: builds (to catch errors), commits any changes, pushes to GitHub.
// The push starts the GitHub Actions workflow, which builds again and publishes the site.
import { spawnSync } from 'node:child_process';

const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32', ...opts });
const out = args => spawnSync('git', args, { encoding: 'utf8', shell: false }).stdout.trim();
const step = t => console.log('\n› ' + t);
const fail = t => { console.error('\n✗ ' + t); process.exit(1); };

step('Building');
if (run('npm', ['run', 'build']).status) fail('The build failed. Fix the errors above, then run deploy again.');

const branch = out(['branch', '--show-current']) || 'main';
if (out(['status', '--porcelain'])) {
  step('Committing changes');
  const msg = process.argv.slice(2).join(' ') || 'Update eBlast';
  run('git', ['add', '-A']);
  if (spawnSync('git', ['commit', '-m', msg, '-m', 'Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>'], { stdio: 'inherit' }).status) fail('Commit failed.');
} else console.log('\nNo new changes to commit.');

step('Pushing to GitHub (' + branch + ')');
if (run('git', ['push', '-u', 'origin', branch]).status) fail('Push failed. Sign in to GitHub in this terminal (for example with "gh auth login"), then run deploy again.');

const repo = out(['remote', 'get-url', 'origin']).match(/github\.com[/:]([^/]+)\/([^/.]+)/);
console.log('\n✓ Pushed. GitHub is building the site now.');
if (repo) console.log(`  Progress: https://github.com/${repo[1]}/${repo[2]}/actions\n  Site:     https://${repo[1].toLowerCase()}.github.io/${repo[2]}/`);
