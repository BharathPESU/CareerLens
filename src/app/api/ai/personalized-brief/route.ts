import { NextRequest, NextResponse } from 'next/server';
import { generateText } from '@/ai/generate';
import { AI_MODELS } from '@/ai/models';

export const dynamic = 'force-dynamic';

/**
 * AI Personalized Career Brief API
 * Uses unified @google/genai via Cloud Run IAM / ADC on devpilot-app.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const userName = typeof body?.userName === 'string' && body.userName.trim() ? body.userName.trim() : 'there';
    const userProfile = body?.userProfile || {};
    const updates = Array.isArray(body?.updates) ? body.updates : [];

    const updatesList = updates
      .slice(0, 15)
      .map((u: { type?: string; title?: string }) => `${u.type || 'update'}: ${u.title || 'Untitled'}`)
      .join('\n');

    const prompt = `You are an AI Career Advisor. Create a personalized career brief for ${userName}.

User Profile:
- Skills: ${Array.isArray(userProfile.skills) ? userProfile.skills.join(', ') : 'Not specified'}
- Interests: ${Array.isArray(userProfile.interests) ? userProfile.interests.join(', ') : 'Not specified'}
- Career Goals: ${Array.isArray(userProfile.goals) ? userProfile.goals.join(', ') : 'Not specified'}

Recent Career Updates:
${updatesList || 'General tech & career growth trends'}

Generate a friendly, personalized brief with:
1. greeting: A warm greeting with the user's name
2. keyUpdates: 3-4 most relevant updates for this user
3. recommendations: 3-4 personalized recommendations based on their skills and goals
4. opportunities: 3-4 specific job/internship/certification opportunities

Format as JSON only. Be conversational and encouraging.`;

    const text = await generateText(prompt, {
      model: AI_MODELS.FAST,
      temperature: 0.8,
      maxOutputTokens: 1024,
    });

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return NextResponse.json(JSON.parse(jsonMatch[0]));
    }

    throw new Error('Failed to parse AI response');
  } catch (error) {
    console.error('Error generating personalized brief:', error);
    return NextResponse.json(
      { error: 'Failed to generate personalized brief' },
      { status: 500 }
    );
  }
}
