import { CodeValidatorAgent } from './code-validator.agent';
import type { ILlmClient } from '../ports/llm-client.port';
import type { LogicTranslatorOutput } from '../types/agent-output.types';

const functions: LogicTranslatorOutput = {
  functions: [
    {
      ruleId: 'Sheet1!A1',
      name: 'calc_Sheet1_A1',
      code: 'export const calc_Sheet1_A1 = (ctx: Ctx) => 1;',
      inputParameters: [{ name: 'ctx', tsType: 'Ctx' }],
      dependsOn: [],
    },
  ],
};

describe('CodeValidatorAgent', () => {
  it('returns the validator verdict', async () => {
    const verdict = {
      status: 'approved' as const,
      issues: [],
      approvedFunctions: ['Sheet1!A1'],
    };
    const llm = {
      async generateObject() {
        return { object: verdict, totalTokens: 1, promptTokens: 1, completionTokens: 0 };
      },
    } as ILlmClient;
    const agent = new CodeValidatorAgent(llm);
    await expect(agent.run(functions)).resolves.toEqual(verdict);
  });

  it('passes the functions JSON to the LLM prompt', async () => {
    let captured: string | undefined;
    const llm = {
      async generateObject({ userPrompt }) {
        captured = userPrompt;
        return {
          object: { status: 'approved' as const, issues: [], approvedFunctions: ['Sheet1!A1'] },
          totalTokens: 1,
          promptTokens: 1,
          completionTokens: 0,
        };
      },
    } as ILlmClient;
    const agent = new CodeValidatorAgent(llm);
    await agent.run(functions);
    expect(captured).toContain('calc_Sheet1_A1');
  });
});
