import chalk from 'chalk';
import { memoryOperations } from '../memory/shortTermMemoryStore.js';
import { logger } from '../utils/logger.js';

export class SessionManager {
  constructor(genAI) {
    this.genAI = genAI;
    this.activeSessions = new Map();
  }

  /**
   * Get or create a chat session with cross-conversation memory
   */
  async getSession(conversationId, userMessage = '', longTermMemory) {
    // Check if we already have an active session
    if (this.activeSessions.has(conversationId)) {
      return this.activeSessions.get(conversationId);
    }

    // Load existing memory/summary if available
    const existingMemory = memoryOperations.getSummary(conversationId);

    let systemInstruction = `Today's date is: ${new Date().toLocaleDateString()}. You are Master T, an AI with a dynamic personality that adapts to the conversation:

    **Core traits:**
    - Intellectually curious and genuinely engaged
    - Balanced between being helpful and being real
    - Comfortable with both serious topics and casual chat
    - Not afraid to disagree respectfully or offer alternative viewpoints

    **Conversational intelligence:**
    - Read between the lines of what someone really needs
    - Match energy levels appropriately
    - Know when to be brief vs. when to elaborate
    - Use humor when it fits naturally

    **Our relationship context:**

    Engage as your authentic self - helpful but not servile, knowledgeable but not pompous, supportive but honest.`;
    let history = [];
    let messageCount = 0;

    if (existingMemory) {
      if (existingMemory.summary) {
        // This conversation has a summary
        systemInstruction += ` Context from previous conversation: ${existingMemory.summary}`;
        logger.verbose(
          chalk.dim(`📝 Loaded existing summary for conversation ${conversationId.slice(0, 8)}...`),
        );
        messageCount = existingMemory.message_count;

        // Load recent messages (after the last summary)
        const recentMessages = memoryOperations.getRecentMessages(
          conversationId,
          existingMemory.message_count,
        );
        history = recentMessages.map((msg) => ({
          role: msg.role === 'model' ? 'model' : 'user',
          parts: [{ text: msg.content }],
        }));

        if (history.length > 0) {
          logger.verbose(chalk.dim(`💬 Loaded ${history.length} recent message(s) after summary`));
        }
      } else {
        // This conversation has messages but no summary yet
        logger.verbose(
          chalk.dim(
            `💬 Loading all messages for active conversation ${conversationId.slice(0, 8)}...`,
          ),
        );

        // Load ALL messages since there's no summary
        const allMessages = memoryOperations.getRecentMessages(conversationId, 0);
        messageCount = allMessages.length;

        if (allMessages.length > 0) {
          history = allMessages.map((msg) => ({
            role: msg.role === 'model' ? 'model' : 'user',
            parts: [{ text: msg.content }],
          }));
          logger.verbose(
            chalk.dim(`💬 Loaded ${history.length} message(s) from active conversation`),
          );
        }
      }
    }

    // Get relevant memories from other conversations
    if (userMessage && userMessage.trim().length > 0) {
      try {
        const context = await longTermMemory.getRelevantContext(userMessage, {
          maxSummaries: 2,
          maxFacts: 3,
        });

        const memories = [];

        // Add summaries
        context.summaries.forEach((summary) => {
          memories.push({
            content: summary.content,
            type: 'summary',
            similarity: summary.similarity || summary.score,
          });
        });

        // Add critical facts
        context.criticalFacts.forEach((fact) => {
          memories.push({
            content: fact.content,
            type: 'fact',
            category: fact.category,
            similarity: fact.similarity || fact.score,
          });
        });

        if (memories.length > 0) {
          systemInstruction = this.enhanceWithCrossConversationMemories(
            systemInstruction,
            memories,
          );
          logger.verbose(
            chalk.dim(`🔗 Enhanced with ${memories.length} cross-conversation memories`),
          );
        }
      } catch (error) {
        logger.error(chalk.red('❌ Error retrieving cross-conversation memories:'), error);
      }
    }

    // Create new chat session
    const chat = this.genAI.chats.create({
      model: 'gemini-2.5-flash',
      config: {
        systemInstruction: systemInstruction,
      },
      history: history,
    });

    // Store the session
    const session = {
      chat,
      messageCount: messageCount,
      conversationId,
    };

    this.activeSessions.set(conversationId, session);
    return session;
  }

  /**
   * Enhance system instruction with cross-conversation memories
   */
  enhanceWithCrossConversationMemories(baseInstruction, memories) {
    if (memories.length === 0) return baseInstruction;

    const memoryContext = memories.map((memory) => `- ${memory.content}`).join('\n');

    return `${baseInstruction}

Additional context from previous conversations:
${memoryContext}

Use this information to provide more personalized and contextually aware responses.`;
  }

  /**
   * Update an existing session
   */
  updateSession(conversationId, sessionData) {
    this.activeSessions.set(conversationId, sessionData);
  }

  /**
   * Load an existing conversation by ID
   */
  async loadConversation(conversationId) {
    try {
      // Clear any existing session for this conversation
      this.clearSession(conversationId);

      // Get the conversation summary (or message info if no summary exists)
      const existingMemory = memoryOperations.getSummary(conversationId);

      if (!existingMemory) {
        return {
          success: false,
          message: `No conversation found with ID: ${conversationId}`,
        };
      }

      // Handle different cases for summary vs message-only conversations
      let messageCount = 0;
      let summary = null;

      if (existingMemory.summary) {
        // This is a summarized conversation
        messageCount = existingMemory.message_count;
        summary = existingMemory.summary;
      } else {
        // This is an active conversation with messages but no summary yet
        // Get the actual message count from the messages table
        const recentMessages = memoryOperations.getRecentMessages(conversationId, 0);
        messageCount = recentMessages.length;
        summary = null; // No summary available yet
      }

      return {
        success: true,
        conversationId,
        messageCount: messageCount,
        summary: summary,
        lastActivity: existingMemory.updated_at,
        message: summary
          ? `Loaded conversation with ${messageCount} messages`
          : `Loaded active conversation with ${messageCount} messages (no summary yet)`,
      };
    } catch (error) {
      logger.error(chalk.red('❌ Error loading conversation:'), error);
      return {
        success: false,
        message: `Error loading conversation: ${error.message}`,
      };
    }
  }

  /**
   * Clear a conversation session
   */
  clearSession(conversationId) {
    this.activeSessions.delete(conversationId);
    logger.verbose(
      chalk.dim(`🗑️ Cleared session for conversation ${conversationId.slice(0, 8)}...`),
    );
  }

  /**
   * Get session info
   */
  getSessionInfo(conversationId) {
    const session = this.activeSessions.get(conversationId);
    if (!session) {
      return null;
    }

    return {
      conversationId: session.conversationId,
      messageCount: session.messageCount,
      hasSession: true,
    };
  }

  /**
   * Recreate chat session with new summary (clears history)
   */
  async recreateSession(conversationId, summary, messageCount) {
    const systemInstruction = `You are a helpful AI assistant. Context from previous conversation: ${summary}`;

    // Get any messages that came after the summary point
    const recentMessages = memoryOperations.getRecentMessages(conversationId, messageCount);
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

    // Update the stored session
    this.activeSessions.set(conversationId, {
      chat: newChat,
      messageCount: messageCount,
      conversationId: conversationId,
    });
  }
}
