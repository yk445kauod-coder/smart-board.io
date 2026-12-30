import { describe, expect, it } from 'vitest';
import { buildAgentSystem, buildOnboardingLines, type AgentContext } from '../../services/ai/teacherAgent/agent';

const base: AgentContext = { subject: 'Science', language: 'English', topic: 'Plants' };

describe('onboarding details in the AI Teacher context', () => {
  it('adds nothing when the optional onboarding fields are empty', () => {
    expect(buildOnboardingLines(base)).toEqual([]);
    expect(buildOnboardingLines({ ...base, teacherName: '   ', materialNames: ['', ' '] })).toEqual([]);
  });

  it('passes the teacher name, teaching mode and material names into the system prompt', () => {
    const system = buildAgentSystem({
      ...base,
      teacherName: 'Yousef',
      teachingMode: 'online',
      materialNames: ['plants.pdf'],
    });
    expect(system).toContain("The teacher's name is Yousef.");
    expect(system).toContain('The lesson is taught as an online session.');
    expect(system).toContain('plants.pdf');
  });

  it('keeps the reply language line even when onboarding is skipped', () => {
    const system = buildAgentSystem(base);
    expect(system).toContain('Write all board text and the explanation in');
    expect(system).not.toContain("The teacher's name");
  });
});
