import { NextRequest, NextResponse } from 'next/server';
import { generateText } from '@/ai/generate';
import { AI_MODELS } from '@/ai/models';

export const dynamic = 'force-dynamic';

/**
 * AI Career Summary API
 * Uses unified @google/genai via Cloud Run IAM / ADC on devpilot-app.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const updates = Array.isArray(body?.updates) ? body.updates : [];
    const userProfile = body?.userProfile || null;

    if (updates.length === 0) {
      return NextResponse.json({ error: 'At least one update is required' }, { status: 400 });
    }

    const updatesSummary = updates
      .slice(0, 20)
      .map((u: { type?: string; title?: string; source?: string }) =>
        `- ${u.type || 'update'}: ${u.title || 'Untitled'} (${u.source || 'CareerLens'})`
      )
      .join('\n');

    const userContext = userProfile
      ? `
User Skills: ${Array.isArray(userProfile.skills) ? userProfile.skills.join(', ') : 'Not specified'}
User Interests: ${Array.isArray(userProfile.interests) ? userProfile.interests.join(', ') : 'Not specified'}
User Goals: ${Array.isArray(userProfile.goals) ? userProfile.goals.join(', ') : 'Not specified'}
`
      : '';

    const prompt = `You are an AI Career Intelligence Advisor. Analyze the following career updates and create a comprehensive summary.

${userContext}

Recent Career Updates:
${updatesSummary}

Generate a JSON response with:
1. weeklyHighlights: Array of 4-5 key highlights from the updates
2. topSkillsInDemand: Array of 5 top skills mentioned across updates
3. personalizedRecommendations: Array of 3-4 personalized recommendations based on user profile
4. industryTrends: A 2-3 sentence summary of current industry trends
5. actionableInsights: Array of 4-5 specific actions the user should take

Format as valid JSON only.`;

    const text = await generateText(prompt, {
      model: AI_MODELS.FAST,
      temperature: 0.7,
      maxOutputTokens: 2048,
    });

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return NextResponse.json(JSON.parse(jsonMatch[0]));
    }

    throw new Error('Failed to parse AI response');
  } catch (error) {
    console.error('Error generating career summary:', error);
    return NextResponse.json(
      { error: 'Failed to generate career summary' },
      { status: 500 }
    );
  }
}
