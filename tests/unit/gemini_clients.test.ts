import { describe, expect, it, vi } from 'vitest';
import { createGeminiTextClient, createStructuredGeminiClient } from '../../src/lib/ai';

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = {
      generateContent: vi.fn(async () => ({ text: '  Test AI response  ' })),
    };
  },
  ThinkingLevel: { LOW: 'LOW' },
  Type: { OBJECT: 'OBJECT', STRING: 'STRING', ARRAY: 'ARRAY' },
}));

describe('Gemini Client Factories', () => {
  it('creates text client and invokes generateContent model call', async () => {
    const textClient = createGeminiTextClient('test-key');
    const reply = await textClient.generateText({
      model: 'gemini-test-model',
      systemInstruction: 'Be helpful.',
      userPrompt: 'Check AQI.',
    });
    expect(reply).toBe('Test AI response');
  });

  it('creates structured JSON client and invokes generateContent with JSON schema', async () => {
    const jsonClient = createStructuredGeminiClient('test-key');
    const jsonReply = await jsonClient.generateStructuredJson({
      model: 'gemini-test-model',
      systemInstruction: 'Return JSON.',
      userDataPrompt: '{}',
    });
    expect(jsonReply).toBe('Test AI response');
  });
});
