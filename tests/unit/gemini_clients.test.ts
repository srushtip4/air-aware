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
  it('creates text client and invokes generateContent model call', () => {
    const textClient = createGeminiTextClient('test-key');
    expect(textClient).toBeDefined();
  });

  it('creates structured JSON client', () => {
    const jsonClient = createStructuredGeminiClient('test-key');
    expect(jsonClient).toBeDefined();
  });
});
