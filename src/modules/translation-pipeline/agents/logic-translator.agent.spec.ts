import { LogicTranslatorAgent } from './logic-translator.agent';
import type { ILlmClient } from '../ports/llm-client.port';
import type { ApplicationSchema, FormulaEntry } from '@/database/schema/application-schema.types';

describe('LogicTranslatorAgent', () => {
  const fixedOutput = {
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

  it('translates formulas without repair context', async () => {
    let captured: string | undefined;
    const llm = {
      async generateObject({ userPrompt }) {
        captured = userPrompt;
        return { object: fixedOutput, totalTokens: 1, promptTokens: 1, completionTokens: 0 };
      },
    } as ILlmClient;
    const agent = new LogicTranslatorAgent(llm);
    const businessLogic: ApplicationSchema['businessLogic'] = {
      formulas: [{ cell: 'Sheet1!A1', rawExpression: '1', dependencies: [] }],
    };

    await expect(agent.run(businessLogic)).resolves.toEqual(fixedOutput);
    expect(captured).toContain('Sheet1!A1');
    expect(captured).not.toContain('REJECTED');
  });

  it('includes repair context when provided', async () => {
    let captured: string | undefined;
    const llm = {
      async generateObject({ userPrompt }) {
        captured = userPrompt;
        return { object: fixedOutput, totalTokens: 1, promptTokens: 1, completionTokens: 0 };
      },
    } as ILlmClient;
    const agent = new LogicTranslatorAgent(llm);
    const businessLogic: ApplicationSchema['businessLogic'] = {
      formulas: [{ cell: 'Sheet1!A1', rawExpression: '1', dependencies: [] }],
    };

    await agent.run(businessLogic, 'ruleId=Sheet1!A1 issue=type_error fix=return number');
    expect(captured).toContain('REJECTED');
    expect(captured).toContain('Sheet1!A1');
  });

  it('filters formulas to repair ruleIds when repair context is given', async () => {
    let captured: string | undefined;
    const llm = {
      async generateObject({ userPrompt }) {
        captured = userPrompt;
        return { object: fixedOutput, totalTokens: 1, promptTokens: 1, completionTokens: 0 };
      },
    } as ILlmClient;
    const agent = new LogicTranslatorAgent(llm);
    const formulas: FormulaEntry[] = [
      { cell: 'Sheet1!A1', rawExpression: '1', dependencies: [] },
      { cell: 'Sheet1!B2', rawExpression: 'A1+1', dependencies: ['Sheet1!A1'] },
    ];

    await agent.run({ formulas }, 'ruleId=Sheet1!B2 issue=syntax');
    expect(captured).toContain('Sheet1!B2');
    expect(captured).not.toContain('"cell": "Sheet1!A1"');
  });

  it('includes schema handoff JSON in the user prompt when provided', async () => {
    let captured: string | undefined;
    const llm = {
      async generateObject({ userPrompt }) {
        captured = userPrompt;
        return { object: fixedOutput, totalTokens: 1, promptTokens: 1, completionTokens: 0 };
      },
    } as ILlmClient;
    const agent = new LogicTranslatorAgent(llm);
    await agent.run(
      { formulas: [{ cell: 'Sheet1!A1', rawExpression: '1', dependencies: [] }] },
      undefined,
      { tableNames: ['orders'], columnMap: { orders: ['id', 'total'] } },
    );
    expect(captured).toContain('Target data schema handoff');
    expect(captured).toContain('orders');
  });

  it('returns empty functions when repair filter matches nothing', async () => {
    const llm = {
      async generateObject() {
        throw new Error('LLM must not be called');
      },
    } as ILlmClient;
    const agent = new LogicTranslatorAgent(llm);
    await expect(agent.run({ formulas: [{ cell: 'Sheet1!A1', rawExpression: '1', dependencies: [] }] }, 'ruleId=Missing!Z9')).resolves.toEqual({
      functions: [],
    });
  });
});
