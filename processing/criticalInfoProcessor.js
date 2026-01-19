import chalk from 'chalk';
import { logger } from '../utils/logger.js';
import { Type } from '@google/genai';

export class CriticalInfoProcessor {
  constructor(genAI) {
    this.genAI = genAI;
  }

  /**
   * Process user message for critical information
   */
  async processUserMessage(userMessage, conversationId, messageNumber) {
    try {
      logger.verbose(chalk.dim('🔍 Checking message for critical information...'));

      const hasCriticalInfo = await this.assessMessageForCriticalInfo(userMessage);

      if (hasCriticalInfo) {
        logger.verbose(chalk.dim('🎯 AI detected critical information, extracting...'));

        const messages = [{ role: 'user', content: userMessage }];
        const criticalInfo = await this.extractCriticalInformation(messages);

        if (criticalInfo && criticalInfo.length > 0) {
          await this.storeCriticalInformation(criticalInfo, conversationId);
          logger.verbose(chalk.dim(`💾 Immediately stored ${criticalInfo.length} critical fact(s)`));
        } else {
          logger.verbose(chalk.dim('🤷 AI detected critical info but extraction returned nothing'));
        }
      } else {
        logger.verbose(chalk.dim('📝 No critical information detected in this message'));
      }
    } catch (error) {
      logger.error(chalk.red('❌ Error in critical info check:'), error);
    }
  }

  /**
   * Use AI to assess if a message contains critical information
   */
  async assessMessageForCriticalInfo(userMessage) {
    logger.verbose(chalk.dim(`🤖 Assessing message: "${userMessage.slice(0, 50)}..."`));

    const assessmentPrompt = `
You are an AI assistant that determines whether a user message contains critical information that should be remembered long-term.

Critical information includes:
- Personal identity (name, age, location, family, relationships)
- Medical information (allergies, conditions, medications, dietary restrictions)
- Any factual statements about the user's personal characteristics
- Age references of any kind (casual mentions, birthday references, etc.)
- Professional information (job, company, skills, career goals)
- Strong preferences, likes, or dislikes
- Important life events, plans, or commitments
- Significant constraints or requirements
- Contact information or important dates
- Things the user explicitly asks to be remembered

NOT critical information:
- General questions or requests
- Casual conversation or opinions about topics
- Temporary states or moods
- Common knowledge or facts
- Simple acknowledgments or greetings

That being said, look for critical information that is shared casually - for example "what can a 40 yeard-old do?" (this has age information which should be stored)

User message: "${userMessage}"

Determine if this message contains critical information and provide a brief reason.
`;

    try {
      // Import Type for schema definition
      const { Type } = await import('@google/genai');

      const response = await this.genAI.models.generateContent({
        model: 'gemini-2.5-flash-lite',
        contents: assessmentPrompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hasCriticalInfo: {
                type: Type.BOOLEAN,
                description: 'Whether the message contains critical information',
              },
              reason: {
                type: Type.STRING,
                description: 'Brief explanation of the assessment',
              },
            },
            required: ['hasCriticalInfo', 'reason'],
          },
        },
      });

      const assessmentText = response.text;
      logger.verbose(chalk.dim(`🔍 AI assessment response: ${assessmentText}`));

      try {
        const assessment = JSON.parse(assessmentText);
        logger.verbose(
          chalk.dim(
            `📊 Parsed assessment: hasCriticalInfo=${assessment.hasCriticalInfo}, reason="${assessment.reason}"`,
          ),
        );
        return assessment.hasCriticalInfo === true;
      } catch (parseError) {
        logger.verbose(chalk.dim('⚠️ JSON parsing failed'));
        logger.verbose(chalk.dim(`Raw response: ${assessmentText}`));
        throw parseError;
      }
    } catch (error) {
      logger.error(chalk.red('❌ Error assessing message for critical info:'), error);
      throw error;
    }
  }

  /**
   * Extract critical information from messages using structured output
   */
  async extractCriticalInformation(messages) {
    logger.verbose(chalk.dim(`🔍 Starting extraction for ${messages.length} messages`));

    const conversationText = messages
      .map((msg) => `${msg.role === 'user' ? 'Human' : 'AI'}: ${msg.content}`)
      .join('\n');

    logger.verbose(
      chalk.dim(`📝 Conversation text for extraction: "${conversationText.slice(0, 100)}..."`),
    );

    const extractionPrompt = `
You are an AI assistant specialized in extracting critical, long-term important information about users from conversations.

Analyze this conversation and extract ONLY the most important facts that should be remembered long-term across different conversations.

Focus on:
- Personal identity (name, age, location, family)
- Medical information (allergies, conditions, medications)
- Professional information (job, skills, company)
- Strong preferences or dislikes
- Important relationships
- Significant life events or plans
- Critical constraints or requirements

DO NOT extract:
- General conversation topics
- Temporary moods or states
- Common knowledge or facts
- Casual mentions without importance

Conversation:
${conversationText}

Return ONLY a JSON array of critical facts. Each fact should be:
1. Standalone and clear
2. About the USER specifically
3. Likely to be relevant in future conversations
4. Factual and specific

If no critical information is found, return an empty array: []

Each fact object should have exactly these fields:
{
  "fact": "clear statement about the user",
  "category": "one of: identity, medical, professional, preferences, relationships, plans, constraints, general",
  "importance": number between 0.0 and 1.0,
  "confidence": number between 0.0 and 1.0
}

Example response:
[
  {
    "fact": "User is allergic to dairy products",
    "category": "medical",
    "importance": 0.9,
    "confidence": 0.95
  }
]
`;

    try {
      logger.verbose(chalk.dim('🤖 Calling AI for fact extraction...'));

      const response = await this.genAI.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: extractionPrompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                fact: {
                  type: Type.STRING,
                  description: 'The critical fact about the user',
                },
                category: {
                  type: Type.STRING,
                  enum: [
                    'identity',
                    'medical',
                    'professional',
                    'preferences',
                    'relationships',
                    'plans',
                    'constraints',
                    'general',
                  ],
                },
                importance: {
                  type: Type.NUMBER,
                  minimum: 0,
                  maximum: 1,
                  description: 'Importance score between 0 and 1',
                },
                confidence: {
                  type: Type.NUMBER,
                  minimum: 0,
                  maximum: 1,
                  description: 'Confidence score between 0 and 1',
                },
              },
              required: ['fact', 'category', 'importance', 'confidence'],
            },
          },
        },
      });

      const extractedText = response.text;
      logger.verbose(chalk.dim(`📋 AI extraction response: ${extractedText}`));

      // Clean up the response text (remove markdown formatting if present)
      let cleanText = extractedText;
      if (cleanText.includes('```json')) {
        cleanText = cleanText.replace(/```json\s*/, '').replace(/```\s*$/, '');
      }
      if (cleanText.includes('```')) {
        cleanText = cleanText.replace(/```\s*/, '').replace(/```\s*$/, '');
      }

      try {
        const criticalFacts = JSON.parse(cleanText);
        logger.verbose(chalk.dim(`📊 Parsed ${criticalFacts.length} facts before filtering`));

        // Validate the response is an array
        if (!Array.isArray(criticalFacts)) {
          logger.verbose(chalk.dim('⚠️ Response is not an array, trying to fix...'));
          return [];
        }

        // Filter by importance and confidence thresholds and validate structure
        const filteredFacts = criticalFacts.filter((fact) => {
          // Validate fact structure
          if (!fact || typeof fact !== 'object') {
            logger.verbose(chalk.dim('⚠️ Invalid fact object, skipping'));
            return false;
          }

          if (
            !fact.fact ||
            !fact.category ||
            typeof fact.importance !== 'number' ||
            typeof fact.confidence !== 'number'
          ) {
            logger.verbose(chalk.dim(`⚠️ Fact missing required fields: ${JSON.stringify(fact)}`));
            return false;
          }

          const meetsThreshold = fact.importance >= 0.7 && fact.confidence >= 0.8;
          return meetsThreshold;
        });

        logger.verbose(chalk.dim(`✅ Returning ${filteredFacts.length} facts after filtering`));
        return filteredFacts;
      } catch (parseError) {
        logger.verbose(chalk.dim('⚠️ JSON parsing failed, trying simple extraction'));
        logger.verbose(chalk.dim(`Parse error: ${parseError.message}`));
        logger.verbose(chalk.dim(`Raw response: ${cleanText}`));

        return [];
      }
    } catch (error) {
      logger.error(chalk.red('❌ Error extracting critical information:'), error);
      logger.error(chalk.red('Error details:'), error.message);
      return [];
    }
  }

  /**
   * Store critical information in long-term memory
   */
  async storeCriticalInformation(criticalFacts, conversationId) {
    const { longTermMemoryOperations } = await import('../memory/longTermMemoryStore.js');

    logger.verbose(chalk.dim(`💾 Storing ${criticalFacts.length} critical facts to Firestore...`));

    for (const fact of criticalFacts) {
      logger.verbose(chalk.dim(`📝 Storing fact: "${fact.fact.slice(0, 50)}..."`));
      try {
        const result = await longTermMemoryOperations.storeCriticalFact(fact.fact, {
          conversationId: conversationId,
          category: fact.category,
          importance: fact.importance,
          confidence: fact.confidence,
        });

        if (result.action === 'stored') {
          logger.verbose(chalk.dim(`✅ Stored new critical fact: "${fact.fact.slice(0, 30)}..."`));
        } else {
          logger.verbose(chalk.dim(`🔄 Skipped duplicate fact: "${fact.fact.slice(0, 30)}..."`));
        }
      } catch (error) {
        logger.error(chalk.red(`❌ Failed to store critical fact:`), error.message);
      }
    }
  }
}
