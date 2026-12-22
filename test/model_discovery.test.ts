import assert from 'node:assert';
import test from 'node:test';
import { getAvailableModelsForAgent } from '../src/core/model_discovery.ts';

test('getAvailableModelsForAgent discovers Claude models including Fable 5.2', async () => {
  const models = await getAvailableModelsForAgent('claude');
  assert.ok(models.length > 0, 'Claude should return models');
  assert.ok(models.some(m => m.id === 'claude-fable-5-2'), 'Should contain claude-fable-5-2');
  assert.ok(models.some(m => m.id === 'claude-sonnet-5-5'), 'Should contain claude-sonnet-5-5');
});

test('getAvailableModelsForAgent discovers Codex models including GPT-6.1', async () => {
  const models = await getAvailableModelsForAgent('codex');
  assert.ok(models.length > 0, 'Codex should return models');
  assert.ok(models.some(m => m.id === 'gpt-6.1-sol'), 'Should contain gpt-6.1-sol');
});

test('getAvailableModelsForAgent discovers Antigravity Gemini models', async () => {
  const models = await getAvailableModelsForAgent('agy');
  assert.ok(models.length > 0, 'Antigravity should return models');
  assert.ok(models.some(m => m.id === 'gemini-4-hydrogen'), 'Should contain gemini-4-hydrogen');
});
