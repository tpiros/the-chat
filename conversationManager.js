import { GoogleGenAI } from '@google/genai';
import chalk from 'chalk';
import { SessionManager } from './session/sessionManager.js';
import { memoryOperations } from './memory/shortTermMemoryStore.js';
import longTermMemoryOperations from './memory/longTermMemoryStore.js';
import { CriticalInfoProcessor } from './processing/criticalInfoProcessor.js';
import { SummaryProcessor } from './processing/summaryProcessor.js';
import { logger } from './utils/logger.js';

class ConversationManager {
  constructor() {
    console.log('API Key loaded:', !!process.env.GEMINI_API_KEY);
    this.genAI = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
    });

    this.sessionManager = new SessionManager(this.genAI);
    this.memoryOperations = memoryOperations;
    this.longTermMemory = longTermMemoryOperations;
    this.criticalInfoProcessor = new CriticalInfoProcessor(this.genAI);
    this.summaryProcessor = new SummaryProcessor(this.genAI);
  }

  /**
   * Handle incoming message with full processing pipeline
   */
  async handleMessage(userMessage, conversationId) {
    try {
      // Get or create chat session
      const session = await this.sessionManager.getSession(
        conversationId,
        userMessage,
        this.longTermMemory,
      );

      // Increment message count
      session.messageCount++;

      logger.verbose(
        chalk.dim(
          `💬 Processing message ${session.messageCount} for conversation ${conversationId.slice(0, 8)}...`,
        ),
      );

      // Save user message
      try {
        this.memoryOperations.saveMessage(conversationId, 'user', userMessage, session.messageCount);
        logger.verbose(chalk.dim(`💬 Saved user message #${session.messageCount}`));
      } catch (error) {
        logger.error(chalk.red('❌ Error saving user message:'), error);
        throw error;
      }

      // Check for critical information in user message
      await this.criticalInfoProcessor.processUserMessage(
        userMessage,
        conversationId,
        session.messageCount,
      );

      // Get AI response
      const response = await session.chat.sendMessage({
        message: userMessage,
      });

      const aiResponse = response.text;

      // Save AI response
      try {
        this.memoryOperations.saveMessage(conversationId, 'model', aiResponse, session.messageCount);
        logger.verbose(chalk.dim(`🤖 Saved AI message #${session.messageCount}`));
      } catch (error) {
        logger.error(chalk.red('❌ Error saving AI message:'), error);
        throw error;
      }

      // Check if summarization is needed
      let summarized = false;
      if (session.messageCount % 5 === 0) {
        logger.verbose(chalk.dim(`📊 Time to summarize - message count: ${session.messageCount}`));
        await this.performSummarization(conversationId, session);
        summarized = true;
      }

      return {
        response: aiResponse,
        messageCount: session.messageCount,
        summarized: summarized,
      };
    } catch (error) {
      logger.error(chalk.red('❌ Error handling message:'), error);
      return {
        response: 'Sorry, I encountered an error processing your request. Please try again.',
        messageCount: 0,
        summarized: false,
      };
    }
  }

  /**
   * Perform summarization and cleanup
   */
  async performSummarization(conversationId, session) {
    try {
      await this.summaryProcessor.summarizeAndCleanup(
        conversationId,
        session,
        this.memoryOperations,
        this.criticalInfoProcessor,
        this.longTermMemory,
        (newSession) => this.sessionManager.updateSession(conversationId, newSession),
      );
    } catch (error) {
      logger.error(chalk.red('❌ Error during summarization:'), error);
    }
  }

  /**
   * Load an existing conversation
   */
  async loadConversation(conversationId) {
    return this.sessionManager.loadConversation(conversationId);
  }

  /**
   * Get conversation list
   */
  getConversationList(limit = 20) {
    try {
      return this.memoryOperations.getConversationList(limit);
    } catch (error) {
      logger.error(chalk.red('❌ Error getting conversation list:'), error);
      return [];
    }
  }

  /**
   * Get session information
   */
  getSessionInfo(conversationId) {
    return this.sessionManager.getSessionInfo(conversationId);
  }

  /**
   * Clear a session
   */
  clearSession(conversationId) {
    this.sessionManager.clearSession(conversationId);
  }

  /**
   * Extract critical information (public method for CLI)
   */
  async extractCriticalInformation(messages) {
    return this.criticalInfoProcessor.extractCriticalInformation(messages);
  }

  /**
   * Store critical information
   */
  async storeCriticalInformation(criticalFacts, conversationId) {
    return this.criticalInfoProcessor.storeCriticalInformation(criticalFacts, conversationId);
  }

  /**
   * Search long-term memories
   */
  async searchLongTermMemories(query, type = null) {
    try {
      if (type === 'facts') {
        return await this.longTermMemory.searchCriticalFacts(query, 10);
      } else if (type === 'summaries') {
        return await this.longTermMemory.searchSummaries(query, 10);
      } else {
        return await this.longTermMemory.getRelevantContext(query, {
          maxSummaries: 5,
          maxFacts: 5,
        });
      }
    } catch (error) {
      logger.error(chalk.red('❌ Error searching long-term memories:'), error);
      return [];
    }
  }

  /**
   * Get long-term memory statistics
   */
  async getLongTermMemoryStats() {
    try {
      return await this.longTermMemory.getMemoryStats();
    } catch (error) {
      logger.error(chalk.red('❌ Error getting long-term memory stats:'), error);
      return { totalMemories: 0, summaries: 0, criticalFacts: 0, categories: {} };
    }
  }

  /**
   * Delete a conversation
   */
  async deleteConversation(conversationId) {
    try {
      // Clear the session first
      this.clearSession(conversationId);

      // Delete from short-term memory
      const result = this.memoryOperations.deleteSummary(conversationId);

      logger.verbose(
        chalk.dim(
          `🗑️ Deleted conversation ${conversationId.slice(0, 8)}... from short-term memory`,
        ),
      );

      return result;
    } catch (error) {
      logger.error(chalk.red('❌ Error deleting conversation:'), error);
      throw error;
    }
  }
}

export default ConversationManager;
