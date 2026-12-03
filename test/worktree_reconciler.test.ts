import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { WorktreeManager } from '../src/runtime/worktree_manager.ts';

test('reconcileOrphans uncommitted changes auto-rescue to rescue branch and removes worktree', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'observatory-reconcile-test-'));
  const repo = path.join(tempRoot, 'main-repo');
  const wtBaseDir = path.join(tempRoot, '.observatory-worktrees');
  fs.mkdirSync(repo, { recursive: true });
  fs.mkdirSync(wtBaseDir, { recursive: true });

  const git = (args: string[], cwd = repo) => execFileSync('git', args, { cwd, stdio: 'ignore' });

  try {
    git(['init', '-b', 'main']);
    git(['config', 'user.name', 'Test Reconciler']);
    git(['config', 'user.email', 'test@example.com']);
    fs.writeFileSync(path.join(repo, 'base.txt'), 'base content\n');
    git(['add', 'base.txt']);
    git(['commit', '-m', 'initial commit']);

    const manager = new WorktreeManager();
    const taskBranch = 'observatory/task_test123_abc-456';
    const wtPath = path.join(wtBaseDir, 'observatory_task_test123_abc-456');

    // Create worktree
    manager.createWorktree(repo, taskBranch, wtPath, 'main');

    // Make uncommitted changes
    fs.writeFileSync(path.join(wtPath, 'new_feature.txt'), 'valuable unsaved code\n');
    fs.appendFileSync(path.join(wtPath, 'base.txt'), 'modified line\n');

    // 1. Dry run test
    const drySummary = manager.reconcileOrphans({ roots: [tempRoot], dryRun: true });
    assert.equal(drySummary.totalFound, 1);
    assert.equal(drySummary.rescuedCount, 1);
    assert.equal(drySummary.cleanedCount, 0);
    assert.equal(drySummary.items[0].action, 'dry_run_rescued');
    assert.equal(drySummary.items[0].uncommittedFilesCount, 2);
    // Worktree should still exist
    assert.ok(fs.existsSync(wtPath), 'Worktree directory should still exist after dry-run');

    // 2. Real run test
    const realSummary = manager.reconcileOrphans({ roots: [tempRoot], dryRun: false });
    assert.equal(realSummary.totalFound, 1);
    assert.equal(realSummary.rescuedCount, 1);
    assert.equal(realSummary.errorsCount, 0);
    assert.equal(realSummary.items[0].action, 'rescued_and_removed');
    assert.ok(realSummary.items[0].rescuedCommitSha, 'Rescued commit SHA should be present');

    // Worktree directory should be deleted
    assert.ok(!fs.existsSync(wtPath), 'Worktree directory should be removed');

    // Rescue branch should exist in repo
    const rescueBranch = realSummary.items[0].rescueBranch!;
    const logOutput = execFileSync('git', ['log', '-n', '1', '--format=%s', rescueBranch], { cwd: repo, encoding: 'utf8' }).trim();
    assert.ok(logOutput.includes('observatory: auto-rescued orphaned task'));

    // Check files in rescue branch
    const showOutput = execFileSync('git', ['show', '--name-only', rescueBranch], { cwd: repo, encoding: 'utf8' });
    assert.ok(showOutput.includes('new_feature.txt'));
    assert.ok(showOutput.includes('base.txt'));

    // Git worktree list in main repo should no longer have the worktree
    const wtList = manager.listWorktrees(repo);
    assert.equal(wtList.length, 1, 'Only main worktree should remain');
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('reconcileOrphans cleans up clean worktrees without rescue commit', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'observatory-clean-test-'));
  const repo = path.join(tempRoot, 'main-repo');
  const wtBaseDir = path.join(tempRoot, '.observatory-worktrees');
  fs.mkdirSync(repo, { recursive: true });
  fs.mkdirSync(wtBaseDir, { recursive: true });

  const git = (args: string[], cwd = repo) => execFileSync('git', args, { cwd, stdio: 'ignore' });

  try {
    git(['init', '-b', 'main']);
    git(['config', 'user.name', 'Test Reconciler']);
    git(['config', 'user.email', 'test@example.com']);
    fs.writeFileSync(path.join(repo, 'base.txt'), 'base content\n');
    git(['add', 'base.txt']);
    git(['commit', '-m', 'initial commit']);

    const manager = new WorktreeManager();
    const taskBranch = 'observatory/task_clean999';
    const wtPath = path.join(wtBaseDir, 'observatory_task_clean999');

    // Create worktree
    manager.createWorktree(repo, taskBranch, wtPath, 'main');

    // Clean run
    const summary = manager.reconcileOrphans({ roots: [tempRoot], dryRun: false });
    assert.equal(summary.totalFound, 1);
    assert.equal(summary.rescuedCount, 0);
    assert.equal(summary.cleanedCount, 1);
    assert.equal(summary.errorsCount, 0);
    assert.equal(summary.items[0].action, 'removed_clean');

    assert.ok(!fs.existsSync(wtPath), 'Clean worktree should be removed');
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('reconcileOrphans purges empty and broken git worktrees safely', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'observatory-broken-test-'));
  const wtBaseDir = path.join(tempRoot, '.observatory-worktrees');
  fs.mkdirSync(wtBaseDir, { recursive: true });

  const emptyDir = path.join(wtBaseDir, 'observatory_empty_folder');
  fs.mkdirSync(emptyDir, { recursive: true });

  const brokenGitDir = path.join(wtBaseDir, 'observatory_broken_git');
  fs.mkdirSync(brokenGitDir, { recursive: true });
  fs.writeFileSync(path.join(brokenGitDir, '.git'), 'gitdir: C:/NonExistentPath/Does/Not/Exist/.git/worktrees/broken\n');

  try {
    const manager = new WorktreeManager();
    const summary = manager.reconcileOrphans({ roots: [tempRoot], dryRun: false });

    assert.equal(summary.totalFound, 2);
    assert.equal(summary.deadPurgedCount, 2);
    assert.equal(summary.errorsCount, 0);

    assert.ok(!fs.existsSync(emptyDir), 'Empty folder should be purged');
    assert.ok(!fs.existsSync(brokenGitDir), 'Broken git folder should be purged');
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
