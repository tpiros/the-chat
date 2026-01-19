import chalk from 'chalk';
import { logger } from '../utils/logger.js';

export class SummaryProcessor {
  constructor(genAI) {
    this.genAI = genAI;
  }

  /**
   * Summarize conversation and clean up old messages
   */
  async summarizeAndCleanup(
    conversationId,
    session,
    memoryOperations,
    criticalInfoProcessor,
    longTermMemory,
    updateSessionCallback,
  ) {
    try {
      const { messageCount } = session;
      const existingMemory = memoryOperations.getSummary(conversationId);
      const previousSummaryMessageCount = existingMemory?.message_count || 0;

      // Get messages that haven't been summarized yet
      const newMessages = memoryOperations.getRecentMessages(
        conversationId,
        previousSummaryMessageCount,
      );

      // 1. Create traditional summary
      const summary = await this.createConversationSummary(newMessages, existingMemory);

      // 2. Only extract critical information if this is the FIRST summarization
      // (to avoid duplicating facts that were already extracted immediately)
      let criticalInfo = [];
      if (previousSummaryMessageCount === 0) {
        logger.verbose(
          chalk.dim('🔍 First summarization - extracting critical information from all messages'),
        );
        criticalInfo = await criticalInfoProcessor.extractCriticalInformation(newMessages);
      } else {
        logger.verbose(
          chalk.dim('🔄 Subsequent summarization - skipping extraction to avoid duplicates'),
        );
      }

      // 3. Save to short-term memory ONLY
      memoryOperations.saveSummary(conversationId, summary, messageCount);

      // Summaries stay in short-term memory only!

      // Store extracted critical information only if we extracted any
      if (criticalInfo && criticalInfo.length > 0) {
        logger.verbose(chalk.dim(`💾 Storing ${criticalInfo.length} critical facts to long-term memory...`));

        for (const fact of criticalInfo) {
          try {
            await longTermMemory.storeCriticalFact(fact.fact, {
              conversationId: conversationId,
              category: fact.category,
              importance: fact.importance,
              confidence: fact.confidence,
            });
            logger.verbose(chalk.dim(`✅ Stored critical fact: "${fact.fact.slice(0, 30)}..."`));
          } catch (error) {
            logger.error(chalk.red(`❌ Failed to store critical fact:`), error.message);
          }
        }

        logger.verbose(chalk.dim(`🧠 Extracted ${criticalInfo.length} critical facts`));
      } else if (previousSummaryMessageCount === 0) {
        logger.verbose(chalk.dim('📭 No critical information found in first summarization'));
      }

      // Clean up old messages
      try {
        const result = memoryOperations.deleteOldMessages(conversationId, messageCount);
        logger.verbose(chalk.dim(`🗑️ Cleaned up ${result.changes} old messages`));
      } catch (error) {
        logger.error(chalk.red('❌ Error deleting old messages:'), error);
        throw error;
      }

      // Recreate session with new summary
      await this.recreateSession(conversationId, summary, messageCount, updateSessionCallback);

      logger.verbose(chalk.dim(`🧹 Enhanced memory processing complete`));
    } catch (error) {
      logger.error(chalk.red('❌ Error during enhanced summarization:'), error);
    }
  }

  /**
   * Create conversation summary using structured output
   */
  async createConversationSummary(newMessages, existingMemory) {
    let summaryPrompt;

    if (existingMemory?.summary) {
      summaryPrompt = `Previous summary: ${existingMemory.summary}\n\nNew conversation messages to incorporate:\n\n`;
    } else {
      summaryPrompt =
        'Create a concise summary of this conversation, focusing on key topics and user interactions:\n\n';
    }

    newMessages.forEach((msg) => {
      const role = msg.role === 'user' ? 'Human' : 'AI';
      summaryPrompt += `${role}: ${msg.content}\n`;
    });

    summaryPrompt +=
      '\nProvide a concise summary that captures the main topics, user preferences, and important context for future conversations.';

    try {
      // Import Type for schema definition
      const { Type } = await import('@google/genai');

      const response = await this.genAI.models.generateContent({
        model: 'gemini-2.5-flash-lite',
        contents: summaryPrompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'Concise summary of the conversation',
              },
              keyTopics: {
                type: Type.ARRAY,
                items: {
                  type: Type.STRING,
                },
                description: 'Main topics discussed',
              },
              userPreferences: {
                type: Type.ARRAY,
                items: {
                  type: Type.STRING,
                },
                description: 'User preferences mentioned',
              },
            },
            required: ['summary'],
          },
        },
      });

      const summaryText = response.text;
      logger.verbose(
        chalk.dim(`📝 Generated structured summary response: ${summaryText.slice(0, 100)}...`),
      );

      try {
        const summaryData = JSON.parse(summaryText);
        logger.verbose(
          chalk.dim(`📝 Generated summary with ${summaryData.keyTopics?.length || 0} key topics`),
        );
        return summaryData.summary;
      } catch (parseError) {
        logger.verbose(
          chalk.dim(`⚠️ JSON parsing failed for structured summary: ${parseError.message}`),
        );
        logger.verbose(chalk.dim(`Raw response: ${summaryText}`));
        throw parseError; // Re-throw to indicate failure
      }
    } catch (error) {
      logger.error(chalk.red('❌ Error creating structured summary:'), error);
      throw error;
    }
  }

  /**
   * Recreate session with new summary
   */
  async recreateSession(conversationId, summary, messageCount, updateSessionCallback) {
    try {
      logger.verbose(
        chalk.dim(
          `🔄 Recreating session for conversation ${conversationId.slice(0, 8)}... with message count: ${messageCount}`,
        ),
      );

      const systemInstruction = `You are a helpful AI assistant. Context from previous conversation: ${summary}`;

      // Get any messages that came after the summary point (should be none right after summarization)
      const { memoryOperations: shortTermMemory } = await import('../memory/shortTermMemoryStore.js');
      const recentMessages = shortTermMemory.getRecentMessages(conversationId, messageCount);
      logger.verbose(
        chalk.dim(`📝 Found ${recentMessages.length} messages after summary point ${messageCount}`),
      );

      const history = recentMessages.map((msg) => ({
        role: msg.role === 'model' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      }));

      const newChat = this.genAI.chats.create({
        model: 'gemini-2.5-flash',
        config: {
          systemInstruction: systemInstruction,
        },
        history: history,
      });

      // Update the session via callback
      const newSession = {
        chat: newChat,
        messageCount: messageCount,
        conversationId: conversationId,
      };

      updateSessionCallback(newSession);
      logger.verbose(chalk.dim(`🔄 Session updated with messageCount: ${messageCount}`));
    } catch (error) {
      logger.error(chalk.red('❌ Error recreating session:'), error);
    }
  }
}
